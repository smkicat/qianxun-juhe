import { NODE_DEFAULT_SIZE, getNodeSpec } from "@/constant/canvas";
import { PromptTemplateOperation } from "@/lib/prompts";
import { STORYBOARD_HEADER_HEIGHT, STORYBOARD_ROW_HEIGHT, storyboardTableHeight } from "@/lib/canvas/canvas-storyboard-layout";
import { normalizeStoryboardAssetBindings } from "@/lib/canvas/canvas-storyboard-assets";
import { bindingForConnectedNode, storyboardComposerContent, storyboardRowReferenceNodeIds } from "@/lib/canvas/canvas-storyboard-materializer";
import type { CanvasImageAngleParams } from "@/components/canvas/canvas-node-angle-dialog";
import type { NodeGenerationInput } from "@/components/canvas/canvas-node-generation";
import { isFrameNode, nodesOutsideCollapsedGroups } from "@/lib/canvas/canvas-frame";
import { nodeSizeFromRatio } from "@/lib/canvas/canvas-node-size";
import { canvasNodeResourceId } from "@/lib/canvas/canvas-resource-id";
import { canvasNodeMentionToken, canvasResourceMentionToken, type CanvasResourceReference } from "@/lib/canvas/canvas-resource-references";
import { getNodeDefinition } from "@/lib/canvas/node-registry";
import { normalizeCanvasMediaNodeSemantics } from "@/lib/canvas/canvas-node-semantics";
import { batchReferenceHandleY } from "@/lib/canvas/canvas-batch-table";
import { scopedLocalStorage } from "@/lib/user-scope";
import type { GenerationTask } from "@/services/api/task-center";
import { CanvasNodeType, type CanvasConnection, type CanvasNodeData, type CanvasNodeMetadata, type CanvasNodeTypeId, type ConnectionHandle, type Position, type StoryboardColumn, type StoryboardRow } from "@/types/canvas";

export function createCanvasNode(type: CanvasNodeTypeId, position: Position, metadata?: CanvasNodeMetadata): CanvasNodeData {
    const builtinSpec = type in NODE_DEFAULT_SIZE ? getNodeSpec(type as CanvasNodeType) : undefined;
    const pluginDefinition = getNodeDefinition(type);
    const spec = builtinSpec || (pluginDefinition ? { width: pluginDefinition.defaultSize.width, height: pluginDefinition.defaultSize.height, title: pluginDefinition.defaultTitle, metadata: pluginDefinition.defaultMetadata } : undefined);
    if (!spec) throw new Error(`未注册的画布节点类型：${type}`);
    const id = `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const now = new Date().toISOString();

    return normalizeCanvasMediaNodeSemantics({
        id,
        type,
        title: spec.title,
        createdAt: now,
        updatedAt: now,
        position: {
            x: position.x - spec.width / 2,
            y: position.y - spec.height / 2,
        },
        width: spec.width,
        height: spec.height,
        metadata: type === CanvasNodeType.Script
            ? { ...spec.metadata, ...metadata, storyboard: metadata?.storyboard || { rows: [1, 2, 3].map((shotNumber) => createStoryboardRow(shotNumber)), visibleColumns: ["shotNumber", "durationSeconds", "videoMotionPrompt", "dialogue", "assets"], referenceNodeIds: [] } }
            : { ...spec.metadata, ...metadata, ...(type === CanvasNodeType.Drawing ? { drawingId: metadata?.drawingId || `${id}-document` } : {}) },
    });
}

export function createStoryboardRow(shotNumber: number, patch: Partial<StoryboardRow> = {}): StoryboardRow {
    return {
        id: `shot-${Date.now()}-${shotNumber}-${Math.random().toString(36).slice(2, 6)}`,
        shotNumber,
        durationSeconds: 6,
        plotDescription: "",
        dialogue: "",
        characters: [],
        narrativeIntent: "",
        viewerPOV: "",
        performanceBlocking: "",
        shotSize: "",
        emotion: "",
        lightingAndAtmosphere: "",
        audioEffects: "",
        camera: "",
        motion: "",
        timeBeats: "",
        imageGenerationPrompt: "",
        videoMotionPrompt: "",
        mustHave: [],
        optionalDetails: [],
        continuityOut: "",
        negativePrompt: "",
        assetBindings: [],
        status: "idle",
        ...patch,
    };
}

// 有结构化变量时由服务端按最新平台模板和用户偏好编译；变量被清除表示用户已做镜头级手动覆盖。
export function storyboardPromptTemplateMetadata(row: StoryboardRow, kind: "image" | "video"): Pick<CanvasNodeMetadata, "promptTemplateOperation" | "promptTemplateVariables"> {
    const variables = kind === "image" ? row.imagePromptTemplateVariables : row.videoPromptTemplateVariables;
    return variables
        ? { promptTemplateOperation: kind === "image" ? PromptTemplateOperation.StoryboardFirstFrame : PromptTemplateOperation.StoryboardVideo, promptTemplateVariables: variables }
        : { promptTemplateOperation: undefined, promptTemplateVariables: undefined };
}

export function cinematicStoryboardColumns(columns?: StoryboardColumn[]): StoryboardColumn[] {
    return Array.from(new Set([
        "shotNumber",
        "durationSeconds",
        "videoMotionPrompt",
        "dialogue",
        "assets",
        ...(columns || []),
        "shotSize",
        "narrativeIntent",
        "viewerPOV",
        "performanceBlocking",
        "camera",
        "motion",
        "timeBeats",
        "lightingAndAtmosphere",
        "continuityOut",
        "negativePrompt",
    ])) as StoryboardColumn[];
}

// 分镜文本任务的模型侧输出契约，字段与 storyboardRowsFromTask 的解析结构一一对应。
// 画布和章节的自定义提示词都需要声明格式，避免拿到自然语言或 Markdown 表格。
export function storyboardRowsOutputContract(requirement: string) {
    return [
        "【受保护输出契约】",
        "- 只返回一个 JSON 对象，不要 Markdown、表格、代码块、注释或任何解释文字。",
        `- 顶层固定为 {"title": string, "rows": object[]}，rows 至少 1 项。${requirement}`,
        "- rows 每项对应一个镜头，按剧情顺序排列；字段缺失时填空字符串或空数组，不要省略字段：",
        "  shotNumber（整数，从 1 递增）、durationSeconds（整数，1-60）、plotDescription（本镜可见的剧情与关键动作）、",
        "  dialogue（本镜实际念出的台词或简短旁白，超长必须拆镜）、characters（本镜出现的角色名数组）、",
        "  narrativeIntent、viewerPOV、performanceBlocking、shotSize（景别）、emotion、lightingAndAtmosphere、",
        "  audioEffects、camera、motion、timeBeats、imageGenerationPrompt（首帧画面提示词）、",
        "  videoMotionPrompt（运镜与结尾状态）、continuityOut、negativePrompt、",
        "  mustHave（数组，最多 3 项）、optionalDetails（数组）。",
        "- 按指定镜头数量和时长拆分。未指定时，以完整覆盖剧情因果、人物关系和关键台词为准。",
    ].join("\n");
}

type StoryboardResultContext = {
    characters: readonly { name: string; assetId?: string; versionId?: string }[];
    assets: readonly { id: string }[];
    count?: number;
    duration?: number;
};

type StoryboardResult = { title?: unknown; rows?: unknown; shots?: unknown; text?: unknown };

// 文本任务把模型正文包在 text 中，提示模板直接返回 shots，章节任务返回 rows。
function parseStoryboardRowsPayload(raw: string): StoryboardResult {
    let value: StoryboardResult;
    try {
        value = JSON.parse(raw);
    } catch {
        throw new Error("分镜任务返回的 JSON 无法解析");
    }
    if (value?.rows !== undefined || value?.shots !== undefined) return value;
    if (typeof value?.text === "string") {
        const start = value.text.indexOf("{");
        const end = value.text.lastIndexOf("}");
        if (start >= 0 && end > start) {
            try {
                return JSON.parse(value.text.slice(start, end + 1));
            } catch {
                throw new Error("分镜任务返回的 JSON 无法解析");
            }
        }
    }
    return {};
}

function storyboardCharacters(value: unknown, context: StoryboardResultContext, shot: number): StoryboardRow["characters"] {
    if (value === undefined) return [];
    if (!Array.isArray(value)) throw new Error(`第 ${shot} 镜角色列表格式无效`);
    return value.map(item => {
        const supplied = typeof item === "string" ? item : item?.characterName;
        if (typeof supplied !== "string" || !supplied.trim()) throw new Error(`第 ${shot} 镜缺少角色名`);
        const name = supplied.trim();
        const byId = context.characters.find(character => character.assetId === (item?.characterAssetId || name));
        const byName = context.characters.filter(character => character.name.trim() === name);
        const match = byId || (byName.length === 1 ? byName[0] : undefined);
        if ((item?.characterAssetId && (!byId || byId.name.trim() !== name)) || (item?.characterVersionId && item.characterVersionId !== match?.versionId)) {
            throw new Error(`第 ${shot} 镜引用了当前工程之外的角色或版本`);
        }
        if (!match?.assetId || !match.versionId) return { characterName: name };
        return { characterName: match.name, characterAssetId: match.assetId, characterVersionId: match.versionId };
    });
}

const storyboardTextFields = [
    "dialogue", "narrativeIntent", "viewerPOV", "performanceBlocking", "shotSize", "emotion",
    "lightingAndAtmosphere", "audioEffects", "camera", "motion", "timeBeats", "continuityOut", "negativePrompt",
    "imageGenerationPrompt", "videoMotionPrompt",
] as const;

export function storyboardRowsFromTask(task: GenerationTask, context: StoryboardResultContext = { characters: [], assets: [] }) {
    if (task.status !== "succeeded") throw new Error("分镜任务尚未成功，保留原有镜头");
    const result = parseStoryboardRowsPayload(task.resultJson || "{}");
    const shots = result.rows === undefined;
    const rawRows = shots ? result.shots : result.rows;
    if (!Array.isArray(rawRows) || !rawRows.length) throw new Error("分镜任务没有返回镜头行");
    if (result.title !== undefined && typeof result.title !== "string") throw new Error("分镜标题格式无效");
    if (context.count && rawRows.length !== context.count) throw new Error(`分镜数量与指定的 ${context.count} 镜不符`);
    const assets = new Set(context.assets.map(asset => asset.id));
    const rows = rawRows.map((value: unknown, index) => {
        const shot = index + 1;
        if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`第 ${shot} 镜格式无效`);
        const raw = value as Record<string, unknown>;
        const description = shots ? raw.description : raw.plotDescription;
        if (typeof description !== "string" || !description.trim()) throw new Error(`第 ${shot} 镜缺少画面描述`);
        if (!shots && raw.shotNumber !== shot) throw new Error(`第 ${shot} 镜序号缺失或不连续`);
        const duration = raw.durationSeconds;
        if (typeof duration !== "number" || !Number.isInteger(duration) || duration < 1 || duration > 60 ||
            (context.duration && duration !== context.duration)) throw new Error(`第 ${shot} 镜时长缺失或不符合要求`);

        // Only copy content fields. Task results cannot assign node IDs, status or generated media.
        const row = createStoryboardRow(shot, { plotDescription: description.trim(), durationSeconds: duration });
        for (const key of storyboardTextFields) {
            const input = shots && key === "imageGenerationPrompt" ? raw.visualPrompt
                : shots && key === "videoMotionPrompt" ? raw.videoPrompt : raw[key];
            if (input === undefined) continue;
            if (typeof input !== "string") throw new Error(`第 ${shot} 镜的 ${key} 必须是文本`);
            row[key] = input;
        }
        for (const key of ["mustHave", "optionalDetails"] as const) {
            const items = raw[key];
            if (items === undefined) continue;
            if (!Array.isArray(items) || items.some(item => typeof item !== "string") || (key === "mustHave" && items.length > 3)) {
                throw new Error(`第 ${shot} 镜的 ${key} 列表格式无效`);
            }
            row[key] = items;
        }
        for (const key of ["imagePromptTemplateVariables", "videoPromptTemplateVariables"] as const) {
            const params = raw[key];
            if (params === undefined) continue;
            if (!params || typeof params !== "object" || Array.isArray(params) || Object.values(params).some(item => typeof item !== "string")) {
                throw new Error(`第 ${shot} 镜提示词变量格式无效`);
            }
            row[key] = params as Record<string, string>;
        }
        row.characters = storyboardCharacters(shots ? raw.characterIds : raw.characters, context, shot);
        const bindings = shots ? raw.assetRefs : raw.assetBindings;
        if (bindings !== undefined) {
            if (!Array.isArray(bindings) || bindings.length > 6 || bindings.some(item => !assets.has(item?.nodeId) || !Number.isFinite(item.priority))) {
                throw new Error(`第 ${shot} 镜含有无效的素材引用`);
            }
            row.assetBindings = normalizeStoryboardAssetBindings(bindings);
            if (row.assetBindings.length !== bindings.length) throw new Error(`第 ${shot} 镜素材角色无效或重复`);
        }
        return row;
    });
    return { title: result.title?.trim(), rows };
}


// 模型切换时必须清理的节点级生成参数：这些参数属于旧模型的能力档位（分辨率/宽高比/质量等），
// 新模型不支持时若残留，会在 buildNodeConfig 的「节点优先、全局兜底」合并中反复叠加（issue #254）。
const NODE_MODEL_GENERATION_PARAMS: ReadonlyArray<keyof CanvasNodeMetadata> = [
    "size",
    "quality",
    "transparentBackground",
    "count",
    "seconds",
    "vquality",
    "generateAudio",
    "watermark",
    "audioVoice",
    "audioFormat",
    "audioSpeed",
    "audioPitch",
    "audioVolume",
    "audioInstructions",
];

export function applyNodeConfigPatch(node: CanvasNodeData, patch: Partial<CanvasNodeMetadata>) {
    const safePatch = patch || {};
    const nextPatch = resetGenerationParamsOnModelSwitch(node, safePatch);
    const next = { ...node, metadata: { ...node.metadata, ...nextPatch } };
    const spec = node.type === CanvasNodeType.Video ? NODE_DEFAULT_SIZE[CanvasNodeType.Video] : NODE_DEFAULT_SIZE[CanvasNodeType.Image];
    const size = typeof safePatch.size === "string" && !node.metadata?.content ? nodeSizeFromRatio(safePatch.size, spec.width, spec.height) : null;
    return size && (node.type === CanvasNodeType.Image || node.type === CanvasNodeType.Video) ? { ...next, ...size, position: { x: node.position.x + node.width / 2 - size.width / 2, y: node.position.y + node.height / 2 - size.height / 2 } } : next;
}

// 切换模型（不同模型标识）时，节点级生成参数必须随旧模型一起失效，回落全局配置；
// 显式传入的同批 patch（如用户同时调整了参数）仍然优先。
function resetGenerationParamsOnModelSwitch(node: CanvasNodeData, patch: Partial<CanvasNodeMetadata>): Partial<CanvasNodeMetadata> {
    if (typeof patch.model !== "string" || patch.model === node.metadata?.model) {
        return patch;
    }
    const reset: Partial<CanvasNodeMetadata> = {};
    for (const key of NODE_MODEL_GENERATION_PARAMS) {
        reset[key] = undefined;
    }
    return { ...reset, ...patch };
}

/**
 * 连线落到目标节点上的吸附点。单端口一侧取边的正中——与 connectionHandleY 保持同一个
 * 口径，否则吸附点和实际画出来的线会对不上（这两处是同一规则的两份实现，改一处必错）。
 */
export function getConnectionTargetAnchor(node: CanvasNodeData, current: ConnectionHandle, handleId?: string, scrollTop = 0) {
    return {
        x: current.handleType === "source" ? node.position.x : node.position.x + node.width,
        y: batchReferenceHandleY(node, handleId) ?? storyboardHandleY(node, handleId, scrollTop) ?? node.position.y + node.height / 2,
    };
}

export function storyboardHandleAtY(node: CanvasNodeData, worldY: number, scrollTop = 0) {
    const rows = node.metadata?.storyboard?.rows || [];
    const localY = worldY - node.position.y - STORYBOARD_HEADER_HEIGHT;
    const tableHeight = storyboardTableHeight(node.height, node.metadata?.storyboardComposerHeight);
    if (rows.length && localY >= 0 && localY <= tableHeight) {
        const index = Math.max(0, Math.min(rows.length - 1, Math.floor((localY + scrollTop) / STORYBOARD_ROW_HEIGHT)));
        return `row:${rows[index].id}`;
    }
    const composerTop = node.height - (node.metadata?.storyboardComposerHeight || 104);
    if (worldY >= node.position.y + composerTop && worldY <= node.position.y + node.height) return "storyboard:context";
    return undefined;
}

function storyboardHandleY(node: CanvasNodeData, handleId?: string, scrollTop = 0) {
    if (node.type !== CanvasNodeType.Script) return undefined;
    if (handleId === "storyboard:context") return node.position.y + node.height - (node.metadata?.storyboardComposerHeight || 104) / 2;
    if (!handleId?.startsWith("row:")) return undefined;
    const rowId = handleId.slice(4);
    const index = (node.metadata?.storyboard?.rows || []).findIndex((row) => row.id === rowId);
    if (index < 0) return undefined;
    const tableHeight = storyboardTableHeight(node.height, node.metadata?.storyboardComposerHeight);
    return node.position.y + STORYBOARD_HEADER_HEIGHT + clamp(index * STORYBOARD_ROW_HEIGHT + STORYBOARD_ROW_HEIGHT / 2 - scrollTop, 4, tableHeight - 4);
}

export function normalizeConnection(firstNodeId: string, secondNodeId: string, nodes: CanvasNodeData[], firstHandleType: "source" | "target") {
    const first = nodes.find((node) => node.id === firstNodeId);
    const second = nodes.find((node) => node.id === secondNodeId);
    if (!first || !second || first.id === second.id) return null;
    if (isFrameNode(first) || isFrameNode(second)) return null;
    if (first.type === CanvasNodeType.Config && second.type === CanvasNodeType.Config) return null;
    if (second.type === CanvasNodeType.Config) return { fromNodeId: first.id, toNodeId: second.id };
    if (first.type === CanvasNodeType.Config && firstHandleType === "target") return { fromNodeId: second.id, toNodeId: first.id };
    if (first.type === CanvasNodeType.Config) return { fromNodeId: first.id, toNodeId: second.id };
    if (firstHandleType === "target") return { fromNodeId: second.id, toNodeId: first.id };
    return { fromNodeId: first.id, toNodeId: second.id };
}

export function attachNodeToStoryboardRow(nodes: CanvasNodeData[], connection: Pick<CanvasConnection, "fromNodeId" | "toNodeId" | "fromHandleId" | "toHandleId">) {
    const fromStoryboardHandle = connection.fromHandleId?.startsWith("row:") || connection.fromHandleId === "storyboard:context";
    const toStoryboardHandle = connection.toHandleId?.startsWith("row:") || connection.toHandleId === "storyboard:context";
    const scriptNodeId = fromStoryboardHandle ? connection.fromNodeId : toStoryboardHandle ? connection.toNodeId : null;
    const handleId = connection.fromHandleId || connection.toHandleId;
    const rowId = handleId?.startsWith("row:") ? handleId.slice(4) : null;
    const linkedNodeId = scriptNodeId === connection.fromNodeId ? connection.toNodeId : connection.fromNodeId;
    const linkedNode = nodes.find((node) => node.id === linkedNodeId);
    const scriptNode = nodes.find((node) => node.id === scriptNodeId && node.type === CanvasNodeType.Script);
    if (!scriptNodeId || !linkedNode || !scriptNode) return nodes;
    const row = rowId ? scriptNode.metadata?.storyboard?.rows.find((item) => item.id === rowId) : undefined;
    const videoPrompt = row ? (row.videoMotionPrompt || row.plotDescription).trim() : "";
    const videoComposerContent = row ? storyboardComposerContent(videoPrompt, storyboardRowReferenceNodeIds(scriptNode, row, nodes, [], false), nodes) : "";

    return nodes.map((node) => {
        if (row && node.id === linkedNode.id && scriptNodeId === connection.fromNodeId && node.type === CanvasNodeType.Video) {
            return { ...node, title: `镜头 ${row.shotNumber} · 视频`, metadata: { ...node.metadata, prompt: videoPrompt, composerContent: videoComposerContent, ...storyboardPromptTemplateMetadata(row, "video"), workflowKind: "shot" as const, workflowTitle: `镜头 ${row.shotNumber} 视频`, shotIndex: row.shotNumber, generationMode: "video" as const, videoEditOperation: node.metadata?.videoEditOperation || "text_to_video", seconds: String(row.durationSeconds) } };
        }
        if (node.id !== scriptNodeId || node.type !== CanvasNodeType.Script) return node;
        const storyboard = node.metadata?.storyboard;
        const binding = bindingForConnectedNode(linkedNode);
        return {
            ...node,
            metadata: {
                ...node.metadata,
                storyboard: {
                    rows: (storyboard?.rows || []).map((item) => item.id !== rowId ? item : scriptNodeId === connection.fromNodeId
                        ? { ...item, imageNodeId: linkedNode.type === CanvasNodeType.Image ? linkedNode.id : item.imageNodeId, videoNodeId: linkedNode.type === CanvasNodeType.Video ? linkedNode.id : item.videoNodeId }
                        : binding && !(item.assetBindings || []).some((candidate) => candidate.nodeId === linkedNode.id)
                          ? { ...item, assetBindings: [...(item.assetBindings || []), binding] }
                          : item),
                    visibleColumns: storyboard?.visibleColumns || ["shotNumber", "durationSeconds", "videoMotionPrompt", "dialogue", "assets"],
                    referenceNodeIds: handleId === "storyboard:context" ? Array.from(new Set([...(storyboard?.referenceNodeIds || []), linkedNode.id])) : storyboard?.referenceNodeIds || [],
                },
            },
        };
    });
}

export function storyboardRowFromHandle(nodes: CanvasNodeData[], nodeId: string, handleId?: string) {
    if (!handleId?.startsWith("row:")) return undefined;
    return nodes.find((node) => node.id === nodeId && node.type === CanvasNodeType.Script)?.metadata?.storyboard?.rows.find((row) => `row:${row.id}` === handleId);
}

export function expandStoryboardTextMentions(prompt: string, references: CanvasResourceReference[]) {
    let expanded = prompt;
    references.filter((reference) => reference.active && reference.kind === "text" && reference.text?.trim()).forEach((reference) => {
        const replacement = `【项目设定：${reference.title}】\n${reference.text!.trim()}`;
        for (const token of [canvasResourceMentionToken(reference), `@${reference.label}`, reference.nodeId ? canvasNodeMentionToken(reference.nodeId) : ""]) {
            if (!token) continue;
            if (expanded.includes(token)) expanded = expanded.split(token).join(replacement);
        }
    });
    return expanded;
}

export function getInputSummary(inputs: NodeGenerationInput[]) {
    return {
        textCount: inputs.filter((input) => input.type === "text").length,
        imageCount: inputs.filter((input) => input.type === "image").length,
        videoCount: inputs.filter((input) => input.type === "video").length,
        audioCount: inputs.filter((input) => input.type === "audio").length,
        characterCount: inputs.filter((input) => input.type === "character").length,
    };
}

function clamp(value: number, min: number, max: number) {
    return Math.min(Math.max(value, min), max);
}

export type NodeAlignmentContext = {
    movingBounds: { left: number; top: number; right: number; bottom: number };
    targets: Array<{ x: number[]; y: number[] }>;
};

export function createNodeAlignmentContext(nodes: CanvasNodeData[], initialPositions: Array<{ id: string; x: number; y: number }>): NodeAlignmentContext | null {
    const movingIds = new Set(initialPositions.map((item) => item.id));
    const initialById = new Map(initialPositions.map((item) => [item.id, item]));
    const movingNodes = nodes.filter((node) => movingIds.has(node.id));
    if (!movingNodes.length) return null;
    const left = Math.min(...movingNodes.map((node) => initialById.get(node.id)?.x ?? node.position.x));
    const top = Math.min(...movingNodes.map((node) => initialById.get(node.id)?.y ?? node.position.y));
    const right = Math.max(...movingNodes.map((node) => (initialById.get(node.id)?.x ?? node.position.x) + node.width));
    const bottom = Math.max(...movingNodes.map((node) => (initialById.get(node.id)?.y ?? node.position.y) + node.height));
    const targets = nodesOutsideCollapsedGroups(nodes).flatMap((node) => {
        if (movingIds.has(node.id)) return [];
        return [{
            x: [node.position.x, node.position.x + node.width / 2, node.position.x + node.width],
            y: [node.position.y, node.position.y + node.height / 2, node.position.y + node.height],
        }];
    });
    return { movingBounds: { left, top, right, bottom }, targets };
}

export function calculateNodeAlignment(context: NodeAlignmentContext | null, rawOffset: Position, threshold: number) {
    if (!context) return { offset: rawOffset, guides: {} as { vertical?: number; horizontal?: number } };
    const { left, top, right, bottom } = context.movingBounds;
    const movingX = [left + rawOffset.x, (left + right) / 2 + rawOffset.x, right + rawOffset.x];
    const movingY = [top + rawOffset.y, (top + bottom) / 2 + rawOffset.y, bottom + rawOffset.y];
    let bestXDelta: number | undefined;
    let bestXGuide: number | undefined;
    let bestYDelta: number | undefined;
    let bestYGuide: number | undefined;
    context.targets.forEach(({ x: targetsX, y: targetsY }) => {
        movingX.forEach((value, anchorIndex) => {
            const target = targetsX[anchorIndex];
            const delta = target - value;
            if (Math.abs(delta) <= threshold && (bestXDelta === undefined || Math.abs(delta) < Math.abs(bestXDelta))) {
                bestXDelta = delta;
                bestXGuide = target;
            }
        });
        movingY.forEach((value, anchorIndex) => {
            const target = targetsY[anchorIndex];
            const delta = target - value;
            if (Math.abs(delta) <= threshold && (bestYDelta === undefined || Math.abs(delta) < Math.abs(bestYDelta))) {
                bestYDelta = delta;
                bestYGuide = target;
            }
        });
    });
    return {
        offset: { x: rawOffset.x + (bestXDelta || 0), y: rawOffset.y + (bestYDelta || 0) },
        guides: { vertical: bestXGuide, horizontal: bestYGuide },
    };
}


export function isHiddenBatchChild(node: CanvasNodeData, nodes: CanvasNodeData[], collapsingBatchIds?: Set<string>) {
    const rootId = node.metadata?.batchRootId;
    if (!rootId) return false;
    const root = nodes.find((item) => item.id === rootId);
    if (root?.parentId && nodes.some((item) => item.id === root.parentId && item.metadata?.frame?.collapsed)) return true;
    if (root && collapsingBatchIds?.has(rootId)) return false;
    return Boolean(root && !root.metadata?.imageBatchExpanded);
}

export function sameStringSet(left: Set<string>, right: Set<string>) {
    if (left.size !== right.size) return false;
    for (const value of left) if (!right.has(value)) return false;
    return true;
}

export function sameNodeSemanticData(left: CanvasNodeData, right: CanvasNodeData) {
    return left.id === right.id && left.type === right.type && left.title === right.title && left.parentId === right.parentId && left.width === right.width && left.height === right.height && left.metadata === right.metadata;
}

export function applyBatchPrimaryImage(root: CanvasNodeData, primary: CanvasNodeData): CanvasNodeData {
    // 主图是根节点对媒体的完整代理；可选字段也必须显式覆盖，避免残留上一张图的存储身份。
    const nextMetadata: NonNullable<CanvasNodeData["metadata"]> = {
        ...root.metadata,
        primaryImageId: primary.id,
        content: primary.metadata?.content,
        storageKey: primary.metadata?.storageKey,
        status: primary.metadata?.status,
        naturalWidth: primary.metadata?.naturalWidth,
        naturalHeight: primary.metadata?.naturalHeight,
        bytes: primary.metadata?.bytes,
        mimeType: primary.metadata?.mimeType,
        errorDetails: primary.metadata?.errorDetails,
        generationErrorCode: primary.metadata?.generationErrorCode,
        failedPromptFingerprint: primary.metadata?.failedPromptFingerprint,
        freeResize: primary.metadata?.freeResize,
    };
    const nextRoot: CanvasNodeData = {
        ...root,
        width: primary.width,
        height: primary.height,
        metadata: nextMetadata,
    };
    const primaryResourceId = canvasNodeResourceId(primary);
    const rootResourceId = canvasNodeResourceId(nextRoot);
    if (primary.metadata?.assetId && primaryResourceId && rootResourceId && primaryResourceId === rootResourceId) {
        nextMetadata.assetId = primary.metadata.assetId;
    } else {
        delete nextMetadata.assetId;
    }
    return nextRoot;
}

export function removeCanvasNodes(nodes: CanvasNodeData[], requestedIds: Set<string>) {
    const removedIds = new Set(requestedIds);
    nodes.forEach((node) => {
        if (requestedIds.has(node.id)) node.metadata?.batchChildIds?.forEach((childId) => removedIds.add(childId));
    });
    const remainingNodes = nodes.filter((node) => !removedIds.has(node.id));
    const nextNodes = remainingNodes.map((node) => {
        const detached = node.parentId && removedIds.has(node.parentId) ? { ...node, parentId: undefined } : node;
        const storyboard = detached.metadata?.storyboard;
        const cleaned = storyboard
            ? {
                  ...detached,
                  metadata: {
                      ...detached.metadata,
                      storyboard: {
                          ...storyboard,
                          referenceNodeIds: storyboard.referenceNodeIds.filter((id) => !removedIds.has(id)),
                          rows: storyboard.rows.map((row) => ({
                              ...row,
                              assetBindings: (row.assetBindings || []).filter((binding) => !removedIds.has(binding.nodeId)),
                              imageNodeId: row.imageNodeId && !removedIds.has(row.imageNodeId) ? row.imageNodeId : undefined,
                              videoNodeId: row.videoNodeId && !removedIds.has(row.videoNodeId) ? row.videoNodeId : undefined,
                          })),
                      },
                  },
              }
            : detached;
        const childIds = cleaned.metadata?.batchChildIds?.filter((childId) => !removedIds.has(childId));
        if (!cleaned.metadata?.isBatchRoot || childIds?.length === cleaned.metadata.batchChildIds?.length) return cleaned;
        const primaryImageId = childIds?.includes(cleaned.metadata.primaryImageId || "") ? cleaned.metadata.primaryImageId : childIds?.[0];
        const primaryNode = remainingNodes.find((item) => item.id === primaryImageId);
        const batchRoot = { ...cleaned, metadata: { ...cleaned.metadata, batchChildIds: childIds, primaryImageId } };
        return primaryNode ? applyBatchPrimaryImage(batchRoot, primaryNode) : batchRoot;
    });
    return { removedIds, nodes: nextNodes };
}

export function buildAngleLabel(params: CanvasImageAngleParams) {
    const horizontal = params.horizontalAngle === 0 ? "正面视角" : params.horizontalAngle > 0 ? `向右旋转 ${params.horizontalAngle} 度` : `向左旋转 ${Math.abs(params.horizontalAngle)} 度`;
    const pitch = params.pitchAngle === 0 ? "水平视角" : params.pitchAngle > 0 ? `俯视 ${params.pitchAngle} 度` : `仰视 ${Math.abs(params.pitchAngle)} 度`;
    return `AI 多角度：${horizontal}，${pitch}，镜头距离 ${params.cameraDistance.toFixed(1)}，${params.wideAngle ? "广角" : "标准"}镜头`;
}

export function buildAnglePrompt(params: CanvasImageAngleParams) {
    return `基于参考图重新生成同一主体的新视角，保持主体、颜色、材质和画面风格一致，不要只做透视变形。${buildAngleLabel(params)}。`;
}
