import { Button, Modal } from "antd";
import { ImagePlus, XCircle } from "lucide-react";
import { useEffect, useState } from "react";

import { CanvasImagePreview } from "@/components/canvas/canvas-image-preview";
import { TaskDetailItem } from "./canvas-project-feedback";
import { generationTaskShowsProgress, generationTaskStageLabel } from "@/lib/generation-task-display";
import { canRetrieveVideoResult, formatTaskLog, type GenerationTask, type TaskLog } from "@/services/api/task-center";
import { CanvasNodeType, type CanvasNodeData } from "@/types/canvas";
import { VideoPlayer } from "@/components/video-player";
import { AppModal } from "@/components/ui/product/app-modal";
import { modelDisplayName, normalizeRunningHubCapability, useEffectiveConfig, type RunningHubWorkflow } from "@/stores/use-config-store";
import { usePluginStore } from "@/stores/use-plugin-store";
import { workflowProviderPluginEnabled } from "@/lib/plugins/builtin/workflows";
import { workflowVideoFieldsFromJson } from "@/lib/model-capabilities";
import { navigateToSettings } from "@/lib/settings-navigation";
import { useResourceVideoPlayback } from "@/hooks/use-resource-video-playback";
import { CachedResourceImage } from "@/components/cached-resource-image";
import { resolveImageUrl } from "@/services/image-storage";
import { buildLibTVVideoSourceUrl } from "@/lib/canvas/libtv-import";

type CanvasProjectStatusDialogsProps = {
    theme: { node: { stroke: string; panel: string; muted: string; fill: string } };
    task: GenerationTask | null;
    taskLogs: TaskLog[];
    taskLoading: boolean;
    taskError?: boolean;
    onCloseTask: () => void;
    onCancelTask?: (task: GenerationTask) => void;
    onRetrieveTask?: (task: GenerationTask) => void;
    retrievingTaskId?: string | null;
    superResolveNode: CanvasNodeData | null;
    onCloseSuperResolve: () => void;
    onCreateMediaWorkflow?: (workflow: RunningHubWorkflow) => void;
    onUseLocalUpscale: () => void;
    previewNode: CanvasNodeData | null;
    previewVideos?: CanvasNodeData[];
    onPreviewVideo?: (id: string) => void;
    onClosePreview: () => void;
    clearConfirmOpen: boolean;
    onCancelClear: () => void;
    onConfirmClear: () => void;
};

export function CanvasProjectStatusDialogs({ theme, task, taskLogs, taskLoading, taskError, superResolveNode, previewNode, previewVideos = [], onPreviewVideo, clearConfirmOpen, onCloseTask, onCancelTask, onRetrieveTask, retrievingTaskId, onCloseSuperResolve, onCreateMediaWorkflow, onUseLocalUpscale, onClosePreview, onCancelClear, onConfirmClear }: CanvasProjectStatusDialogsProps) {
    const config = useEffectiveConfig();
    const enabled = usePluginStore((state) => workflowProviderPluginEnabled(state.runtimeStatuses, "runninghub"));
    const input = superResolveNode?.type === CanvasNodeType.Image ? "referenceImage" : superResolveNode?.type === CanvasNodeType.Video ? "referenceVideo" : "referenceAudio";
    const mediaNames = { image: "图片", video: "视频", audio: "音频" };
    const workflows = superResolveNode ? config.runningHub.workflows.filter((workflow) => {
        const fields = workflow.fields?.length ? workflow.fields : workflowVideoFieldsFromJson(workflow.workflowJson);
        return fields.some((field) => field.enabled !== false && field.source === input);
    }) : [];
    const previewSource = useResolvedPreviewSource(previewNode?.type === CanvasNodeType.Image ? previewNode : null);
    return (
        <>
            <Modal title="任务详情" open={Boolean(task)} footer={null} width="min(920px, calc(100vw - 32px))" onCancel={onCloseTask}>
                {task ? (
                    <div className="space-y-4 text-sm">
                        {taskError ? <p role="status">任务详情暂时无法刷新，正在重试。</p> : null}
                        <div className="grid grid-cols-2 gap-3 rounded-lg border p-3" style={{ borderColor: theme.node.stroke, background: theme.node.panel }}>
                            <TaskDetailItem label="当前阶段" value={generationTaskStageLabel(task)} />
                            {generationTaskShowsProgress(task) ? <TaskDetailItem label="进度" value={`${task.progress ?? 0}%`} /> : null}
                            <TaskDetailItem label="模型" value={task.model ? modelDisplayName(config, task.model) : "默认模型"} />
                            <TaskDetailItem label="任务 ID" value={task.id} />
                            <TaskDetailItem label="创建时间" value={formatTaskTime(task.createdAt)} />
                            <TaskDetailItem label="开始时间" value={formatTaskTime(task.startedAt)} />
                            <TaskDetailItem label="完成时间" value={formatTaskTime(task.completedAt)} />
                            <TaskDetailItem label="耗时" value={formatTaskDuration(task)} />
                        </div>
                        <div>
                            <div className="mb-2 text-xs font-semibold" style={{ color: theme.node.muted }}>
                                提示词
                            </div>
                            <div className="h-32 overflow-y-auto whitespace-pre-wrap rounded-lg p-3 text-xs leading-5" style={{ background: theme.node.fill }}>
                                {task.prompt || "未记录"}
                            </div>
                        </div>
                        <TaskGenerationParameters inputJson={task.inputJson} theme={theme} />
                        {task.error ? <p role="status" className="whitespace-pre-wrap break-words">{task.error}</p> : null}
                        {onRetrieveTask && canRetrieveVideoResult(task) ? (
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <p>查询原任务并取回视频，不会重新生成。</p>
                                <Button loading={retrievingTaskId === task.id} onClick={() => onRetrieveTask(task)}>取回结果</Button>
                            </div>
                        ) : null}
                        {onCancelTask && (task.status === "queued" || task.status === "running") ? (
                            <div className="flex justify-end">
                                <Button danger icon={<XCircle className="size-4" />} onClick={() => onCancelTask(task)}>
                                    取消任务
                                </Button>
                            </div>
                        ) : null}
                        <div>
                            <div className="mb-2 text-xs font-semibold" style={{ color: theme.node.muted }}>
                                任务日志
                            </div>
                            <pre className="max-h-64 overflow-auto rounded-lg bg-neutral-950 p-3 text-[var(--fs-label)] leading-5 text-neutral-100">
                                {taskLoading ? "加载中..." : taskLogs.length ? taskLogs.map((log) => `[${new Date(log.createdAt).toLocaleString()}] ${log.level.toUpperCase()} ${formatTaskLog(log)}`).join("\n") : "暂无日志"}
                            </pre>
                        </div>
                    </div>
                ) : null}
            </Modal>

            <Modal title="媒体工作流" open={Boolean(superResolveNode)} centered footer={null} onCancel={onCloseSuperResolve}>
                <div className="space-y-4 py-3">
                    <div className="rounded-lg border p-3 text-sm leading-6" style={{ borderColor: theme.node.stroke, background: theme.node.panel, color: theme.node.muted }}>
                        {input === "referenceImage" ? "图片超分、抠图或拆层" : input === "referenceVideo" ? "视频超分、擦除、翻译或配音" : "人声分离或音频增强"}需要对应的 RunningHub 工作流。选择后仅在画布创建连线。请在新节点核对参数，执行时将上传素材至第三方，可能产生费用。
                    </div>
                    {!enabled ? <p>请先在插件中心启用 RunningHub 工作流。</p>
                        : !config.runningHub.enabled ? <p>请先在模型配置中启用 RunningHub 并保存工作流。</p>
                        : !config.runningHub.allowReferenceUpload ? <p>尚未允许上传本机参考素材，请在工作流设置中核对服务地址和素材上传密钥。</p>
                        : !workflows.length ? <p>没有匹配的工作流，请在字段配置中将输入映射为{input === "referenceImage" ? "参考图片" : input === "referenceVideo" ? "参考视频" : "参考音频"}。</p>
                        : <div className="max-h-64 space-y-2 overflow-auto">
                            {workflows.map((workflow) => (
                                <Button key={`${workflow.kind}:${workflow.workflowId}`} block className="justify-start" onClick={() => onCreateMediaWorkflow?.(workflow)}>
                                    <span className="truncate">{workflow.title || workflow.workflowId}</span>
                                    <span className="ml-auto text-xs opacity-60">输出{mediaNames[normalizeRunningHubCapability(workflow.capability, config.runningHub.capability)]}</span>
                                </Button>
                            ))}
                        </div>}
                    <div className="flex flex-wrap justify-end gap-2">
                        <Button onClick={() => { onCloseSuperResolve(); navigateToSettings({ section: "runninghub", continueCreation: true }); }}>配置工作流</Button>
                        {input === "referenceImage" && <Button icon={<ImagePlus className="size-4" />} onClick={onUseLocalUpscale}>使用本地高质量放大</Button>}
                    </div>
                </div>
            </Modal>

            {previewNode?.type === CanvasNodeType.Video && (
                <CanvasVideoScreening video={previewNode} videos={previewVideos} onSelect={onPreviewVideo} onClose={onClosePreview} />
            )}

            {previewSource && previewNode?.type === CanvasNodeType.Image ? (
                <CanvasImagePreview
                    src={previewSource}
                    alt={previewNode.title || "图片"}
                    onClose={onClosePreview}
                />
            ) : null}

            <Modal
                title="清空画布？"
                open={clearConfirmOpen}
                centered
                onCancel={onCancelClear}
                footer={
                    <>
                        <Button onClick={onCancelClear}>取消</Button>
                        <Button danger type="primary" onClick={onConfirmClear}>
                            清空
                        </Button>
                    </>
                }
            >
                <p className="text-sm opacity-60">这会删除当前画布上的所有节点和连线。</p>
            </Modal>
        </>
    );
}

function CanvasVideoScreening({ video, videos, onSelect, onClose }: {
    video: CanvasNodeData;
    videos: CanvasNodeData[];
    onSelect?: (id: string) => void;
    onClose: () => void;
}) {
    const content = video.metadata?.content || "";
    const playback = useResourceVideoPlayback(video.metadata?.storageKey || "", video.metadata?.importSource?.provider === "libtv" ? buildLibTVVideoSourceUrl(content) : content);
    const index = videos.findIndex((item) => item.id === video.id);
    const first = Math.max(0, Math.min(index - 5, videos.length - 11));
    const [failed, setFailed] = useState("");
    return (
        <AppModal title={index < 0 ? "视频预览" : `视频预览　${index + 1} / ${videos.length}`} open centered footer={null}
            onCancel={onClose} flush width="min(1200px, calc(100vw - 32px))"
            styles={{ body: { maxHeight: "84vh", overflow: "auto", background: "var(--workspace-canvas-deep)" } }}>
            <div className="flex min-h-48 items-center justify-center bg-black text-white">
                {playback.url && failed !== playback.url ? (
                    <VideoPlayer key={video.id} src={playback.url} mimeType={playback.compatible ? "video/mp4" : video.metadata?.mimeType}
                        title={video.title || "视频预览"} hasAudio={video.metadata?.hasAudio} className="max-h-[68vh] max-w-full bg-black"
                        onError={() => { if (!playback.requestCompatible()) setFailed(playback.url); }} />
                ) : playback.loading ? "正在读取视频…" : <Button onClick={() => { setFailed(""); playback.retry(); }}>重新读取视频</Button>}
            </div>
            {index >= 0 && videos.length > 1 && onSelect && (
                <div className="flex items-center gap-2 p-2">
                    <Button size="small" disabled={!index} onClick={() => onSelect(videos[index - 1].id)}>上一条</Button>
                    <div className="thin-scrollbar flex min-w-0 flex-1 gap-2 overflow-x-auto">
                        {videos.slice(first, first + 11).map((item, offset) => {
                            const poster = item.metadata?.videoPreview;
                            const selected = item.id === video.id;
                            return <button type="button" key={item.id} ref={(el) => { if (selected) el?.scrollIntoView({ block: "nearest", inline: "nearest" }); }}
                                className="w-24 shrink-0 overflow-hidden rounded-md border-2 border-transparent bg-black text-xs text-white aria-pressed:border-primary"
                                aria-pressed={selected} title={item.title} onClick={() => onSelect(item.id)}>
                                <div className="grid h-12 place-items-center overflow-hidden">
                                    {poster ? <CachedResourceImage storageKey={poster.storageKey} src={poster.content} alt="" className="size-full object-cover" fallback="视频" /> : first + offset + 1}
                                </div>
                                <span className="block truncate p-1">{item.title || `视频 ${first + offset + 1}`}</span>
                            </button>;
                        })}
                    </div>
                    <Button size="small" disabled={index === videos.length - 1} onClick={() => onSelect(videos[index + 1].id)}>下一条</Button>
                </div>
            )}
        </AppModal>
    );
}

function useResolvedPreviewSource(node: CanvasNodeData | null) {
    const [source, setSource] = useState("");
    useEffect(() => {
        let cancelled = false;
        if (!node || node.type !== CanvasNodeType.Image) {
            setSource("");
            return;
        }
        const content = node.metadata?.content || "";
        const fallback = node.metadata?.previewContent || content;
        if (!node.metadata?.storageKey) {
            setSource(fallback);
            return;
        }
        setSource("");
        void resolveImageUrl(node.metadata.storageKey, fallback, { cacheMiss: true })
            .then((resolved) => { if (!cancelled) setSource(resolved || fallback); })
            .catch(() => { if (!cancelled) setSource(fallback); });
        return () => { cancelled = true; };
    }, [node]);
    return source;
}

function TaskGenerationParameters({ inputJson, theme }: { inputJson?: string; theme: CanvasProjectStatusDialogsProps["theme"] }) {
    const fields = taskParameterRows(inputJson);
    return (
        <div>
            <div className="mb-2 text-xs font-semibold" style={{ color: theme.node.muted }}>生成参数</div>
            {fields.length ? (
                <div className="grid grid-cols-2 gap-x-5 gap-y-1 rounded-lg border p-3 sm:grid-cols-3" style={{ borderColor: theme.node.stroke, background: theme.node.panel }}>
                    {fields.map((field) => <TaskDetailItem key={field.label} label={field.label} value={field.value} />)}
                </div>
            ) : (
                <div className="rounded-lg p-3 text-xs" style={{ background: theme.node.fill, color: theme.node.muted }}>暂无参数记录</div>
            )}
        </div>
    );
}

function taskParameterRows(inputJson?: string) {
    if (!inputJson) return [] as Array<{ label: string; value: string }>;
    let input: Record<string, unknown>;
    try {
        const parsed: unknown = JSON.parse(inputJson);
        input = asRecord(parsed);
    } catch {
        return [] as Array<{ label: string; value: string }>;
    }
    const config = asRecord(input.config);
    const rows: Array<{ label: string; value: string }> = [];
    const add = (label: string, value: unknown) => {
        if (value === undefined || value === null || value === "") return;
        rows.push({ label, value: String(value) });
    };
    add("尺寸 / 比例", config.size);
    add("分辨率", config.vquality || config.quality);
    add("秒数", config.videoSeconds === undefined ? undefined : `${config.videoSeconds} 秒`);
    add("生成数量", config.count);
    add("生成声音", booleanLabel(config.videoGenerateAudio));
    add("水印", booleanLabel(config.videoWatermark));
    add("音色", config.audioVoice);
    add("音频格式", config.audioFormat);
    add("音频速度", config.audioSpeed);
    addReference("引用图片", input.referenceImages, "图片");
    addReference("引用视频", input.referenceVideos, "视频");
    addReference("引用音频", input.referenceAudios, "音频");
    return rows;

    function addReference(label: string, value: unknown, kind: string) {
        if (!Array.isArray(value) || !value.length) return;
        const names = value
            .map((item) => (typeof item === "object" && item !== null && "name" in item ? String((item as { name?: unknown }).name || "") : ""))
            .filter(Boolean);
        const suffix = names.length ? `（${names.slice(0, 3).join("、")}${names.length > 3 ? "…" : ""}）` : "";
        rows.push({ label, value: `${value.length} 个${kind}${suffix}` });
    }
}

function asRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function booleanLabel(value: unknown) {
    if (value === true || value === "true") return "开启";
    if (value === false || value === "false") return "关闭";
    return "";
}

function formatTaskTime(value?: string) {
    if (!value) return "未记录";
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) ? new Date(timestamp).toLocaleString() : value;
}

function formatTaskDuration(task: GenerationTask) {
    const start = Date.parse(task.startedAt || task.createdAt);
    const end = task.completedAt ? Date.parse(task.completedAt) : task.status === "queued" || task.status === "running" ? Date.now() : Number.NaN;
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return task.completedAt ? "未记录" : "未完成";
    const milliseconds = Math.max(0, end - start);
    const totalSeconds = Math.round(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return minutes ? `${minutes}分 ${seconds}秒` : `${seconds}秒`;
}
