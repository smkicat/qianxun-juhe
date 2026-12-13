import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { App } from "antd";
import { nanoid } from "nanoid";

import { canvasBatchLimit, generationBatchStatus, isGenerationSubmissionUncertainError } from "@/lib/canvas/canvas-generation-batch";
import { captureUserScope, userScopeMatches, type CapturedUserScope } from "@/lib/user-scope-guard";
import type { ConfirmedGenerationInputs } from "./canvas-assistant-proposal-snapshot";
import { buildGenerationConfig, createGenerationRetryContext, generationTaskMetadata, resetGenerationTaskMetadata } from "@/lib/canvas/canvas-project-generation";
import { shouldBlockManualRetry } from "@/lib/generation-error";
import { listGenerationTasks } from "@/services/api/task-center";
import { useConfigStore, useEffectiveConfig } from "@/stores/use-config-store";
import { useUserStore } from "@/stores/use-user-store";
import { isLocalWorkspaceMode } from "@/services/workspace-mode";
import type { CanvasGenerationBatch, CanvasGenerationBatchItem, CanvasGenerationBatchMode, CanvasNodeData } from "@/types/canvas";

import type { CanvasNodeGenerationOptions } from "./use-canvas-generation-executor";
import type { CanvasNodeGenerationMode } from "@/components/canvas/canvas-node-prompt-panel";

const SCHEDULER_INTERVAL_MS = 2_000;
const MAX_BATCH_HISTORY = 20;

type BatchTarget = Pick<CanvasGenerationBatchItem, "rowId" | "nodeId">;

type UseCanvasGenerationBatchesOptions = {
    connectionsRef: { current: ConfirmedGenerationInputs["connections"] };
    assets: ConfirmedGenerationInputs["assets"];
    skills: ConfirmedGenerationInputs["skills"];
    projectId: string;
    projectLoaded: boolean;
    nodes: CanvasNodeData[];
    nodesRef: { current: CanvasNodeData[] };
    setNodes: Dispatch<SetStateAction<CanvasNodeData[]>>;
    handleGenerateNode: (nodeId: string, mode: CanvasNodeGenerationMode, prompt: string, options?: CanvasNodeGenerationOptions) => Promise<void>;
};

export function useCanvasGenerationBatches({ projectId, projectLoaded, nodes, nodesRef, connectionsRef, assets, skills, setNodes, handleGenerateNode }: UseCanvasGenerationBatchesOptions) {
    const { message, modal } = App.useApp();
    const effectiveConfig = useEffectiveConfig();
    const isAiConfigReady = useConfigStore((state) => state.isAiConfigReady);
    const activeTaskLimit = useUserStore((state) => state.runtimeLimits.activeTaskLimit);
    const localMode = isLocalWorkspaceMode();
    // A persisted batch is history, never consent to spend. Keep one snapshot
    // per explicit submission in this window only, shared by all its rows.
    const approvals = useRef(new Map<string, {
        scope: CapturedUserScope; nodeId: string; sourceId: string; projectId: string;
        inputs: ConfirmedGenerationInputs; operationId: string;
    }>());
    const approveItems = useCallback((batchId: string, sourceId: string, items: CanvasGenerationBatchItem[], inputNodes: CanvasNodeData[]) => {
        if (!localMode) return;
        const scope = captureUserScope();
        const inputs = structuredClone({ nodes: inputNodes, connections: connectionsRef.current, config: effectiveConfig, assets, skills });
        for (const item of items) {
            approvals.current.set(batchItemKey(batchId, item.id), {
                scope, nodeId: item.nodeId, sourceId, projectId, inputs, operationId: "canvas:" + nanoid(),
            });
        }
    }, [assets, connectionsRef, effectiveConfig, localMode, projectId, skills]);
    const session = useRef(0);
    useEffect(() => {
        const current = approvals.current;
        return () => {
            session.current++;
            current.clear();
        };
    }, [projectId]);
    const schedulingRef = useRef(false);
    const controllersRef = useRef(new Map<string, AbortController>());

    const updateBatch = useCallback(
        (sourceNodeId: string, batchId: string, updater: (batch: CanvasGenerationBatch) => CanvasGenerationBatch) => {
            setNodes((current) => {
                let changed = false;
                const next = current.map((node) => {
                    if (node.id !== sourceNodeId || !node.metadata?.generationBatches?.length) return node;
                    const batches = node.metadata.generationBatches.map((batch) => {
                        if (batch.id !== batchId) return batch;
                        const updated = updater(batch);
                        if (updated !== batch) changed = true;
                        return updated;
                    });
                    return changed ? { ...node, metadata: { ...node.metadata, generationBatches: batches } } : node;
                });
                return changed ? next : current;
            });
        },
        [setNodes],
    );

    const enqueueGenerationBatch = useCallback(
        (sourceNodeId: string, mode: CanvasGenerationBatchMode, targets: BatchTarget[], options?: { concurrency?: number }) => {
            const sourceNode = nodesRef.current.find((node) => node.id === sourceNodeId);
            if (!sourceNode || !targets.length) return;
            const activeNodeIds = new Set((sourceNode.metadata?.generationBatches || []).flatMap((batch) => batch.items.filter((item) => ["waiting", "submitting", "queued", "running"].includes(item.status)).map((item) => item.nodeId)));
            const availableTargets = targets.filter((target) => !activeNodeIds.has(target.nodeId));
            if (!availableTargets.length) {
                message.info("所选镜头已在生成批次中");
                return;
            }
            const now = new Date().toISOString();
            const batch: CanvasGenerationBatch = {
                id: nanoid(),
                projectId,
                sourceNodeId,
                mode,
                status: "queued",
                items: availableTargets.map((target) => ({ id: nanoid(), ...target, status: "waiting", retryCount: 0 })),
                concurrency: options?.concurrency ? Math.max(1, Math.min(10, Math.floor(options.concurrency))) : undefined,
                createdAt: now,
                updatedAt: now,
            };
            approveItems(batch.id, sourceNodeId, batch.items, nodesRef.current);
            setNodes((current) =>
                current.map((node) =>
                    node.id === sourceNodeId
                        ? {
                              ...node,
                              metadata: {
                                  ...node.metadata,
                                  generationBatches: [...(node.metadata?.generationBatches || []), batch].slice(-MAX_BATCH_HISTORY),
                              },
                          }
                        : node,
                ),
            );
            return batch.id;
        },
        [approveItems, message, nodesRef, projectId, setNodes],
    );

    const reconcileBatches = useCallback(() => {
        setNodes((current) => {
            const nodeById = new Map(current.map((node) => [node.id, node]));
            let changed = false;
            const nextNodes = current.map((sourceNode) => {
                const batches = sourceNode.metadata?.generationBatches;
                if (!batches?.length) return sourceNode;
                let sourceChanged = false;
                const nextBatches = batches.map((batch) => {
                    if (batch.projectId !== projectId) return batch;
                    let batchChanged = false;
                    const nextItems = batch.items.map((item) => {
                        if (item.status === "succeeded" || item.status === "failed" || item.status === "cancelled") return item;
                        const node = nodeById.get(item.nodeId);
                        let patch: Partial<CanvasGenerationBatchItem> | null = null;
                        if (!node) {
                            patch = { status: "failed", errorDetails: "目标节点已不存在" };
                        } else if (node.metadata?.status === "success" && node.metadata.content) {
                            patch = { status: "succeeded", taskId: node.metadata.taskId, errorDetails: undefined, submissionUncertain: false };
                        } else if (node.metadata?.status === "error") {
                            const errorDetails = node.metadata.errorDetails || "生成失败";
                            patch = {
                                status: node.metadata.taskStatus === "cancelled" ? "cancelled" : "failed",
                                taskId: node.metadata.taskId,
                                errorDetails,
                                submissionUncertain: node.metadata.generationSubmissionState === "unknown" || isGenerationSubmissionUncertainError(new Error(errorDetails)),
                            };
                        } else if (node.metadata?.taskId) {
                            const taskStatus = node.metadata.taskStatus;
                            patch = {
                                taskId: node.metadata.taskId,
                                // 后端成功后还要下载并写入媒体，节点真正拿到内容才算批次成功。
                                status: taskStatus === "queued" ? "queued" : taskStatus === "failed" ? "failed" : taskStatus === "cancelled" ? "cancelled" : "running",
                                errorDetails: undefined,
                            };
                        } else if (node.metadata?.generationSubmissionState === "unknown") {
                            patch = { status: "failed", submissionUncertain: true, errorDetails: "提交状态不确定，请先在任务中心核对" };
                        } else if (item.status === "submitting" && !controllersRef.current.has(batchItemKey(batch.id, item.id))) {
                            patch = localMode && !approvals.current.has(batchItemKey(batch.id, item.id))
                                ? { status: "failed", submissionUncertain: true, errorDetails: "提交状态不确定，请先在任务中心核对" }
                                : { status: "waiting", errorDetails: undefined };
                        } else if (localMode && item.status === "waiting" && !approvals.current.has(batchItemKey(batch.id, item.id))) {
                            patch = { status: "failed", errorDetails: "未提交，请重新确认生成" };
                        }
                        if (!patch || !itemChanged(item, patch)) return item;
                        batchChanged = true;
                        return { ...item, ...patch };
                    });
                    const nextBatch = batchChanged ? { ...batch, items: nextItems } : batch;
                    const status = generationBatchStatus(nextBatch);
                    if (!batchChanged && status === batch.status) return batch;
                    sourceChanged = true;
                    return { ...nextBatch, status, updatedAt: new Date().toISOString() };
                });
                if (!sourceChanged) return sourceNode;
                changed = true;
                return { ...sourceNode, metadata: { ...sourceNode.metadata, generationBatches: nextBatches } };
            });
            return changed ? nextNodes : current;
        });
    }, [localMode, projectId, setNodes]);

    // 仅查询当前画布的活跃任务来安排批次，跨画布并发仍由后端创建任务时原子校验。
    const scheduleWaitingItems = useCallback(async (signal: AbortSignal) => {
        if (!projectLoaded || schedulingRef.current || (localMode && !approvals.current.size)) return;
        schedulingRef.current = true;
        try {
            const currentNodes = nodesRef.current;
            // 没有当前画布的等待项时无需查询任务中心，避免空画布持续轮询。
            const hasWaitingItems = currentNodes.some((sourceNode) =>
                (sourceNode.metadata?.generationBatches || []).some((batch) => batch.projectId === projectId && batch.status !== "completed" && batch.status !== "cancelled" && batch.items.some((item) => item.status === "waiting")),
            );
            if (!hasWaitingItems) return;

            const tasks = await listGenerationTasks(100, { projectId, activeOnly: true }, undefined, signal).catch(() => null);
            if (!tasks || signal.aborted) return;
            const liveNodes = nodesRef.current;
            const activeTaskCount = tasks.filter((task) => task.status === "queued" || task.status === "running").length;
            const nodeById = new Map(liveNodes.map((node) => [node.id, node]));
            const pendingReservations = [...controllersRef.current.keys()].filter((key) => {
                const [, itemId] = key.split(":");
                const item = liveNodes
                    .flatMap((node) => node.metadata?.generationBatches || [])
                    .flatMap((batch) => batch.items)
                    .find((candidate) => candidate.id === itemId);
                return item ? !nodeById.get(item.nodeId)?.metadata?.taskId : false;
            }).length;
            const limit = localMode ? canvasBatchLimit(useUserStore.getState().user?.id, activeTaskLimit) : activeTaskLimit;
            let availableSlots = Math.max(0, limit - activeTaskCount - pendingReservations);
            if (!availableSlots) return;

            const candidates: Array<{ batch: CanvasGenerationBatch; item: CanvasGenerationBatchItem; node: CanvasNodeData }> = [];
            for (const sourceNode of liveNodes) {
                for (const batch of sourceNode.metadata?.generationBatches || []) {
                    if (batch.projectId !== projectId || batch.status === "completed" || batch.status === "cancelled") continue;
                    let batchAvailableSlots = batch.concurrency
                        ? Math.max(0, batch.concurrency - batch.items.filter((item) => ["submitting", "queued", "running"].includes(item.status)).length)
                        : Number.POSITIVE_INFINITY;
                    for (const item of batch.items) {
                        if (item.status !== "waiting" || availableSlots <= 0 || batchAvailableSlots <= 0) continue;
                        if (localMode && !approvals.current.has(batchItemKey(batch.id, item.id))) continue;
                        const node = nodeById.get(item.nodeId);
                        if (!node) continue;
                        // 已绑定任务或已有成品的节点交给恢复/对账链路处理，绝不重复提交。
                        if (node.metadata?.taskId || node.metadata?.generationSubmissionState === "unknown" || (node.metadata?.status === "success" && node.metadata.content)) continue;
                        candidates.push({ batch, item, node });
                        availableSlots -= 1;
                        batchAvailableSlots -= 1;
                    }
                }
            }

            for (const { batch, item, node } of candidates) {
                const key = batchItemKey(batch.id, item.id);
                if (controllersRef.current.has(key)) continue;
                const approval = approvals.current.get(key);
                approvals.current.delete(key);
                if (localMode && (!approval || !userScopeMatches(approval.scope) || approval.nodeId !== node.id || approval.projectId !== projectId || approval.sourceId !== batch.sourceNodeId)) continue;
                const confirmedNode = approval ? approval.inputs.nodes.find((input) => input.id === node.id) : node;
                if (!confirmedNode) continue;
                const generationMode: CanvasNodeGenerationMode = batch.mode === "storyboard_video" ? "video" : "image";
                const generationConfig = buildGenerationConfig(approval?.inputs.config ?? effectiveConfig, confirmedNode, generationMode);
                if (!isAiConfigReady(generationConfig, generationConfig.model)) {
                    updateBatch(batch.sourceNodeId, batch.id, (current) => withUpdatedItem(current, item.id, { status: "failed", errorDetails: "生成模型未配置，请完成配置后重试" }));
                    continue;
                }
                const prompt = (confirmedNode.metadata?.composerContent || confirmedNode.metadata?.prompt || "").trim();
                if (!prompt) {
                    updateBatch(batch.sourceNodeId, batch.id, (current) => withUpdatedItem(current, item.id, { status: "failed", errorDetails: "生成提示词为空" }));
                    continue;
                }
                const controller = new AbortController();
                const dispatchedSession = session.current;
                controllersRef.current.set(key, controller);
                updateBatch(batch.sourceNodeId, batch.id, (current) => withUpdatedItem(current, item.id, { status: "submitting", errorDetails: undefined }));
                void handleGenerateNode(node.id, generationMode, prompt, {
                    controller,
                    confirmedInputs: approval?.inputs,
                    clientOperationId: confirmedNode.metadata?.retryOf ? confirmedNode.metadata.taskClientOperationId : approval?.operationId,
                    onCapacityRejected: () => {
                        if (approval && session.current === dispatchedSession && userScopeMatches(approval.scope) && !controller.signal.aborted) approvals.current.set(key, approval);
                    },
                    waitForTaskCapacity: true,
                    skipDuplicateConfirmation: true,
                    retryContext:
                        confirmedNode.metadata?.retryOf && confirmedNode.metadata.attemptGroupId && confirmedNode.metadata.taskClientOperationId
                            ? { retryOf: confirmedNode.metadata.retryOf, attemptGroupId: confirmedNode.metadata.attemptGroupId, clientOperationId: confirmedNode.metadata.taskClientOperationId }
                            : undefined,
                }).finally(() => {
                    controllersRef.current.delete(key);
                    reconcileBatches();
                });
            }
        } finally {
            schedulingRef.current = false;
        }
    }, [activeTaskLimit, effectiveConfig, handleGenerateNode, isAiConfigReady, localMode, nodesRef, projectId, projectLoaded, reconcileBatches, updateBatch]);

    const retryFailedBatchItems = useCallback(
        (sourceNodeId: string, batchId: string, itemId?: string) => {
            const batch = findBatch(nodesRef.current, sourceNodeId, batchId);
            if (!batch) return;
            const failedItems = batch.items.filter((item) => item.status === "failed" && (!itemId || item.id === itemId));
            if (!failedItems.length) return message.info("没有需要重试的失败项");
            const nodeById = new Map(nodesRef.current.map((node) => [node.id, node]));
            const blockedItems = failedItems.filter((item) => {
                const node = nodeById.get(item.nodeId);
                return item.submissionUncertain || shouldBlockManualRetry({ code: node?.metadata?.generationErrorCode || node?.metadata?.taskErrorCode, message: item.errorDetails || node?.metadata?.errorDetails }, node?.metadata?.taskStage);
            });
            const retryableItems = failedItems.filter((item) => !blockedItems.includes(item));
            if (blockedItems.length) message.warning(`${blockedItems.length} 个镜头需要先处理失败原因，请打开对应节点查看`);
            if (!retryableItems.length) return;
            const retry = async () => {
                const scope = captureUserScope();
                const retryContexts = new Map<string, Awaited<ReturnType<typeof createGenerationRetryContext>>>();
                await Promise.all(
                    retryableItems.map(async (item) => {
                        const retryNode = nodeById.get(item.nodeId);
                        if (!retryNode?.metadata?.taskId) return;
                        retryContexts.set(item.nodeId, await createGenerationRetryContext(retryNode.metadata.taskId, retryNode.metadata.attemptGroupId));
                    }),
                );
                if (!userScopeMatches(scope) || findBatch(nodesRef.current, sourceNodeId, batchId) !== batch) return;
                const retryItemIds = new Set(retryableItems.map((item) => item.id));
                const retryNodeIds = new Set(retryableItems.map((item) => item.nodeId));
                const nextNodes = nodesRef.current.map((node) => {
                    if (node.id === sourceNodeId) {
                        const batches = (node.metadata?.generationBatches || []).map((currentBatch) => {
                            if (currentBatch.id !== batchId) return currentBatch;
                            const items = currentBatch.items.map((item) =>
                                retryItemIds.has(item.id) ? { ...item, status: "waiting" as const, taskId: undefined, errorDetails: undefined, submissionUncertain: false, retryCount: item.retryCount + 1 } : item,
                            );
                            const nextBatch = { ...currentBatch, items, updatedAt: new Date().toISOString() };
                            return { ...nextBatch, status: generationBatchStatus(nextBatch) };
                        });
                        return { ...node, metadata: { ...node.metadata, generationBatches: batches } };
                    }
                    if (!retryNodeIds.has(node.id)) return node;
                    const retryContext = retryContexts.get(node.id);
                    return {
                        ...node,
                        metadata: {
                            ...resetGenerationTaskMetadata(node.metadata),
                            ...(retryContext
                                ? {
                                      retryOf: retryContext.retryOf,
                                      attemptGroupId: retryContext.attemptGroupId,
                                      taskClientOperationId: retryContext.clientOperationId,
                                  }
                                : {}),
                        },
                    };
                });
                approveItems(batchId, sourceNodeId, retryableItems, nextNodes);
                setNodes(nextNodes);
                message.success(`已将 ${retryableItems.length} 个失败项重新加入等待队列`);
            };
            if (localMode) {
                modal.confirm({ title: `重新提交 ${retryableItems.length} 项生成任务？`, content: "将使用当前节点内容和模型，可能产生费用。", okText: "确认生成", cancelText: "取消", onOk: retry });
            } else void retry();
        },
        [approveItems, localMode, message, modal, nodesRef, setNodes],
    );

    const stopRemainingBatchItems = useCallback(
        (sourceNodeId: string, batchId: string) => {
            const batch = findBatch(nodesRef.current, sourceNodeId, batchId);
            if (!batch) return;
            const nodeById = new Map(nodesRef.current.map((node) => [node.id, node]));
            // 只允许停止还在本地等待队列中的项目。进入 submitting 后请求可能已经被服务端接收，
            // 即使前端尚未拿到 taskId 也不能再把它标成取消，避免隐藏已提交任务。
            const stoppableItems = batch.items.filter((item) => item.status === "waiting" && !nodeById.get(item.nodeId)?.metadata?.taskId);
            if (!stoppableItems.length) return message.info("没有尚未提交的任务");
            modal.confirm({
                title: "停止剩余任务？",
                content: `将停止 ${stoppableItems.length} 个尚未提交的任务；已经排队或运行的任务会继续。`,
                okText: "停止剩余任务",
                cancelText: "继续生成",
                okButtonProps: { danger: true },
                onOk: () => {
                    const latestNodeById = new Map(nodesRef.current.map((node) => [node.id, node]));
                    const latestBatch = findBatch(nodesRef.current, sourceNodeId, batchId);
                    const latestStoppableItems = latestBatch
                        ? latestBatch.items.filter((item) => item.status === "waiting" && stoppableItems.some((candidate) => candidate.id === item.id) && !latestNodeById.get(item.nodeId)?.metadata?.taskId)
                        : [];
                    const stoppableIds = new Set(latestStoppableItems.map((item) => item.id));
                    for (const id of stoppableIds) approvals.current.delete(batchItemKey(batchId, id));
                    updateBatch(sourceNodeId, batchId, (current) => {
                        const items = current.items.map((item) => (stoppableIds.has(item.id) ? { ...item, status: "cancelled" as const, errorDetails: undefined } : item));
                        const nextBatch = { ...current, items, updatedAt: new Date().toISOString() };
                        return { ...nextBatch, status: generationBatchStatus(nextBatch) };
                    });
                },
            });
        },
        [message, modal, nodesRef, updateBatch],
    );

    useEffect(() => {
        if (!projectLoaded) return;
        if (approvals.current.size) {
            // Discard snapshots when a waiting row is removed, cancelled or undone.
            const waiting = new Set<string>();
            for (const node of nodes) {
                for (const batch of node.metadata?.generationBatches ?? []) {
                    for (const item of batch.items) {
                        if (item.status === "waiting" || item.status === "submitting") waiting.add(batchItemKey(batch.id, item.id));
                    }
                }
            }
            for (const key of approvals.current.keys()) if (!waiting.has(key)) approvals.current.delete(key);
        }
        reconcileBatches();
    }, [nodes, projectLoaded, reconcileBatches]);

    useEffect(() => {
        if (!projectLoaded) return;
        const controller = new AbortController();
        void scheduleWaitingItems(controller.signal);
        const timer = window.setInterval(() => {
            reconcileBatches();
            void scheduleWaitingItems(controller.signal);
        }, SCHEDULER_INTERVAL_MS);
        return () => {
            controller.abort();
            window.clearInterval(timer);
        };
    }, [projectLoaded, reconcileBatches, scheduleWaitingItems]);

    return {
        enqueueGenerationBatch,
        retryFailedBatchItems,
        stopRemainingBatchItems,
    };
}

function batchItemKey(batchId: string, itemId: string) {
    return `${batchId}:${itemId}`;
}

function itemChanged(item: CanvasGenerationBatchItem, patch: Partial<CanvasGenerationBatchItem>) {
    return Object.entries(patch).some(([key, value]) => item[key as keyof CanvasGenerationBatchItem] !== value);
}

function withUpdatedItem(batch: CanvasGenerationBatch, itemId: string, patch: Partial<CanvasGenerationBatchItem>) {
    const items = batch.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item));
    const nextBatch = { ...batch, items, updatedAt: new Date().toISOString() };
    return { ...nextBatch, status: generationBatchStatus(nextBatch) };
}

function findBatch(nodes: CanvasNodeData[], sourceNodeId: string, batchId: string) {
    return nodes.find((node) => node.id === sourceNodeId)?.metadata?.generationBatches?.find((batch) => batch.id === batchId);
}
