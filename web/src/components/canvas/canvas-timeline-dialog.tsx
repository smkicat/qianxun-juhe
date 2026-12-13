import "./canvas-media-editors.css";
import { App, Button, Dropdown, Input, InputNumber, Progress } from "antd";
import { AppModal } from "@/components/ui/product/app-modal";
import { Tooltip } from "@/components/ui/base/tooltip";
// 二期：多轨时间线编辑弹窗。
// 数据源是项目级 TimelineProject：视频/音频节点自动入轨，字幕条目转字幕片段。
// 交互：拖拽移动片段（吸附播放头/片段边缘）、左右边缘裁剪、删除、播放头跳转。

import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";

import { Captions, Clapperboard, FolderOpen, Library, Lock, LockOpen, Maximize2, MoreHorizontal, Music2, Plus, Scissors, Trash2, Upload, Video, Wand2, ZoomIn, ZoomOut } from "lucide-react";
import { downloadOwnedOrBrowserMedia, saveOwnedOrBrowserBlob, saveOwnedOrBrowserVideoBlob } from "@/services/desktop-media-save";
import { getDesktopAppBinding } from "@/services/desktop-runtime";
import { cancelGenerationTask } from "@/services/api/task-center";
import { ownedResourceIdFromMediaRef, resourceStorageKey } from "@/services/api/resources";
import type { TimelineRenderResult } from "@/services/api/timeline-tasks";
import { beginLocalExecutorSession, localExecutorFrozenInputKey, nextLocalExecutorClientOperationId, runOwnedTimelineRender, type LocalExecutorIntentState } from "@/lib/plugins/builtin/editor/local-executor-session";
import { captureUserScope } from "@/lib/user-scope-guard";

import { CanvasTimelineRuler } from "./canvas-timeline-ruler";
import { CanvasTimelinePreview } from "./canvas-timeline-preview";
import { canvasThemes } from "@/lib/canvas-theme";
import { useActiveTheme } from "@/stores/canvas/use-canvas-theme-store";
import { buildTimelineFromNodes, isNodeInTimeline, subtitlesForVideoClip, syncTimelineSubtitleClips } from "@/lib/timeline/timeline-build";
import { canPlaceAt, clampClipDurationByNeighbors, closeTimelineGaps, findNearestAvailablePlacement } from "@/lib/timeline/timeline-placement";
import { canRedo, canUndo, createEditorHistory, pushEditorHistory, redoEditorHistory, undoEditorHistory, type EditorHistory } from "@/lib/timeline/editor-history";
import { computeSnap } from "@/lib/timeline/timeline-snap";
import { DEFAULT_AUDIO_TRACK_ID, DEFAULT_VIDEO_TRACK_ID, normalizeTimelineProject } from "@/lib/timeline/timeline-tracks";
import { formatTimelineTime, getTimelinePxPerMs, getTimelineTrackWidth, getFitTimelineZoom, zoomIn, zoomOut } from "@/lib/timeline/timeline-view";
import { exportTimelineToMp4 } from "@/lib/timeline/timeline-export";
import { buildSubtitleSrt, getOrderedSubtitleClips, getVisibleMediaClips, type TimelineRenderSource } from "@/lib/timeline/timeline-to-ffmpeg";
import type { CanvasNodeData } from "@/types/canvas";
import type { SrtEntry, TimelineClip, TimelineDirectMedia, TimelineProject } from "@/types/timeline";

const MIN_CLIP_DURATION_MS = 100;
const TRACK_ROW_HEIGHT = 52;
const SNAP_THRESHOLD_PX = 8;

type CanvasTimelineDialogProps = {
    projectId?: string;
    node: CanvasNodeData;
    open: boolean;
    nodes: CanvasNodeData[];
    timeline: TimelineProject | null;
    onClose: () => void;
    onOpenSubtitleDialog?: (nodeId: string) => void;
    onSave: (timeline: TimelineProject) => void | Promise<void>;
    onSaveSubtitles: (nodeId: string, entries: SrtEntry[]) => void;
    /** 打开项目素材库选择器（由页面层接线） */
    onOpenAssetLibrary?: () => void;
    /** 打开项目资产库选择器（由页面层接线） */
    onOpenProjectAssets?: () => void;
    /** 上传本地音视频并返回直连媒体描述（仅时间线作用域，不创建画布节点） */
    onUploadLocalFiles: (files: File[]) => Promise<TimelineDirectMedia[]>;
    /** 页面层持有：素材库/上传创建节点后，调用该引用把节点加入时间线草稿 */
    addNodeToTimelineRef?: MutableRefObject<((node: CanvasNodeData) => void) | null>;
    /** 页面层持有：素材库/项目资产直连媒体（不落画布）入轨通道 */
    addMediaToTimelineRef?: MutableRefObject<((media: TimelineDirectMedia) => void) | null>;
    /** 把合成结果保存为新视频节点放回画布（页面层接线） */
    onCreateAssembledNode: (blob: Blob, title: string) => Promise<CanvasNodeData | null>;
    onAttachRenderedVideo?: (result: TimelineRenderResult, title: string) => Promise<CanvasNodeData | null>;
};

export async function runTimelineDialogSaveAttempt(save: () => Promise<void>, close: () => void) {
    try {
        await save();
        close();
        return undefined;
    } catch (error) {
        return error;
    }
}

type ClipDragMode = "move" | "trim-start" | "trim-end";

type DragState =
    | { mode: "move"; clipId: string; startClientX: number; originalStartMs: number }
    | { mode: "trim-start"; clipId: string; startClientX: number; originalStartMs: number; originalDurationMs: number; originalSourceStartMs: number }
    | { mode: "trim-end"; clipId: string; startClientX: number; originalStartMs: number; originalDurationMs: number }
    | null;

export function CanvasTimelineDialog({
    projectId,
    node,
    open,
    nodes,
    timeline,
    onClose,
    onOpenSubtitleDialog,
    onSave,
    onSaveSubtitles,
    onOpenAssetLibrary,
    onOpenProjectAssets,
    onUploadLocalFiles,
    addNodeToTimelineRef,
    addMediaToTimelineRef,
    onCreateAssembledNode,
    onAttachRenderedVideo,
}: CanvasTimelineDialogProps) {
    const { message } = App.useApp();
    const theme = canvasThemes[useActiveTheme()];
    const [history, setHistory] = useState<EditorHistory & { gesture?: DragState }>(() => createEditorHistory(buildTimelineFromNodes([])));
    const draft = history.current;
    const [playheadMs, setPlayheadMs] = useState(0);
    const [zoomLevel, setZoomLevel] = useState(1);
    const [selection, setSelection] = useState<Set<string>>(() => new Set());
    const selectedClipId = selection.size === 1 ? selection.values().next().value : undefined;
    const setSelectedClipId = useCallback((id: string | null) => setSelection(new Set(id ? [id] : [])), []);
    const [snapEnabled, setSnapEnabled] = useState(true);
    const [previewPlaying, setPreviewPlaying] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [finalizingExport, setFinalizingExport] = useState(false);
    const finalizingExportRef = useRef(false);
    const exportControllerRef = useRef<AbortController | null>(null);
    const renderIntent = useRef<LocalExecutorIntentState | null>(null);
    const desktop = typeof window !== "undefined" ? getDesktopAppBinding() : undefined;
    const savePackage = desktop?.SaveTimelinePackage;
    const nativeRender = projectId && desktop?.SaveOwnedMedia;
    useEffect(() => {
        if (!open) exportControllerRef.current?.abort();
        return () => exportControllerRef.current?.abort();
    }, [open]);
    const [saving, setSaving] = useState(false);
    const [exportPercent, setExportPercent] = useState(0);
    const [exportDetail, setExportDetail] = useState("");
    const dragRef = useRef<DragState>(null);
    const scrollRef = useRef<HTMLDivElement>(null);
    const trackAreaRef = useRef<HTMLDivElement>(null);
    const uploadInputRef = useRef<HTMLInputElement>(null);
    const toolbarRef = useRef<HTMLDivElement>(null);
    const addGroupProbeRef = useRef<HTMLDivElement>(null);
    const moreBtnRef = useRef<HTMLSpanElement>(null);

    const initializedRef = useRef(false);

    // 打开弹窗：优先复用项目时间线，否则从画布节点自动构建；播放头定位到触发节点片段。
    // 仅首次打开时构建草稿：素材上传/素材库插入会触发 nodes 变化，不能因此重建草稿丢弃编辑。
    useEffect(() => {
        if (!open) {
            initializedRef.current = false;
            return;
        }
        if (initializedRef.current) return;
        initializedRef.current = true;
        const base = timeline ? normalizeTimelineProject(timeline) : buildTimelineFromNodes(nodes);
        const next = timeline ? syncTimelineSubtitleClips(base, nodes) : base;
        dragRef.current = null;
        setHistory(createEditorHistory(next));
        setPlayheadMs(0);
        setZoomLevel(1);
        setSelectedClipId(null);
        setPreviewPlaying(false);
        const triggerClip = next.clips.find((clip) => clip.nodeId === node.id);
        if (triggerClip) setPlayheadMs(triggerClip.startMs);
    }, [open, node.id, nodes, timeline, setSelectedClipId]);

    const pxPerMs = getTimelinePxPerMs(zoomLevel);
    const durationMs = Math.max(1_000, draft.durationMs);
    const [viewportWidth, setViewportWidth] = useState(900);
    const trackWidth = useMemo(() => getTimelineTrackWidth(durationMs, zoomLevel, viewportWidth), [durationMs, zoomLevel, viewportWidth]);

    useEffect(() => {
        if (!open) return;
        const measure = () => {
            setViewportWidth(trackAreaRef.current?.clientWidth || 900);
        };
        measure();
        const observer = new ResizeObserver(measure);
        if (trackAreaRef.current) observer.observe(trackAreaRef.current);
        return () => observer.disconnect();
    }, [open]);

    // 工具栏自适应：按钮总数过多或容器变窄时，把「添加素材/上传本地/素材库/项目资产」收进「更多」菜单，
    // 工具栏保持单行不换行；容器变宽后自动恢复内联展示。
    // 素材组用隐藏探针测量自然宽度，展开/收起两种形态下算出的核心区宽度一致，判定不随当前状态震荡。
    const [addGroupCollapsed, setAddGroupCollapsed] = useState(false);
    const toolbarObserverRef = useRef<ResizeObserver | null>(null);
    const measureToolbar = useCallback(() => {
        const el = toolbarRef.current;
        const probe = addGroupProbeRef.current;
        if (!el || !probe) return;
        const addGroupWidth = probe.offsetWidth;
        const shownAddWidth = addGroupCollapsed ? (moreBtnRef.current?.offsetWidth ?? 56) : addGroupWidth;
        const expandedWidth = el.scrollWidth - shownAddWidth + addGroupWidth;
        setAddGroupCollapsed(expandedWidth > el.clientWidth + 2);
    }, [addGroupCollapsed]);
    const ensureToolbarObserved = useCallback(() => {
        const el = toolbarRef.current;
        if (!el || toolbarObserverRef.current) return;
        const observer = new ResizeObserver(measureToolbar);
        toolbarObserverRef.current = observer;
        observer.observe(el);
        measureToolbar();
    }, [measureToolbar]);
    useEffect(() => {
        if (!open) return;
        // AntD Modal 内容经门户延迟挂载，首次 effect 时 toolbarRef 可能为空；
        // afterOpenChange 兜底确保动画结束后一定完成测量与观察。
        ensureToolbarObserved();
        return () => {
            toolbarObserverRef.current?.disconnect();
            toolbarObserverRef.current = null;
        };
    }, [open, ensureToolbarObserved]);

    const applyDraft = (updater: (current: TimelineProject) => TimelineProject, gesture: DragState = null) => {
        setHistory((state) => {
            const next = updater(state.current);
            if (next === state.current) return state;
            const endMs = next.clips.reduce((max, clip) => Math.max(max, clip.startMs + clip.durationMs), 0);
            const current = { ...next, durationMs: Math.max(endMs, 1_000) };
            if (gesture && gesture === state.gesture) return { ...state, current };
            return { ...pushEditorHistory(state, current), gesture };
        });
    };

    const navigateHistory = (direction: "undo" | "redo") => {
        const next = direction === "undo" ? undoEditorHistory(history) : redoEditorHistory(history);
        if (!next) return;
        dragRef.current = null;
        setPreviewPlaying(false);
        setHistory(next);
        setPlayheadMs((ms) => Math.min(ms, next.current.durationMs));
        const selected = next.current.clips.find((clip) => clip.id === selectedClipId);
        if (!selected || next.current.tracks.some((track) => track.id === selected.trackId && track.locked)) setSelectedClipId(null);
    };

    const updateClip = (clipId: string, patch: Partial<TimelineClip>) => {
        applyDraft((current) => {
            const target = current.clips.find((clip) => clip.id === clipId);
            if (!target || current.tracks.some((track) => track.id === target.trackId && track.locked)) return current;
            if (Object.entries(patch).every(([key, value]) => target[key as keyof TimelineClip] === value)) return current;
            return { ...current, clips: current.clips.map((clip) => clip.id === clipId ? { ...clip, ...patch } : clip) };
        }, dragRef.current);
    };

    const updateSelectedMediaNumbers = (patch: Partial<TimelineClip>) => {
        const clip = draft.clips.find((item) => item.id === selectedClipId);
        if (!clip) return;
        if (patch.startMs !== undefined) {
            const next = findNearestAvailablePlacement({
                targetStartMs: Math.max(0, Math.round(patch.startMs)), durationMs: clip.durationMs,
                trackId: clip.trackId, excludeClipId: clip.id, clips: draft.clips,
            });
            if (!next.fits) return;
            patch = { ...patch, startMs: next.startMs };
        }
        if (patch.durationMs !== undefined) {
            const durationMs = clampClipDurationByNeighbors({
                clipId: clip.id, startMs: clip.startMs, requestedDurationMs: Math.round(patch.durationMs),
                trackId: clip.trackId, clips: draft.clips,
            });
            if (durationMs < MIN_CLIP_DURATION_MS) return;
            patch = { ...patch, durationMs };
        }
        updateClip(clip.id, patch);
    };

    const moveClip = (clipId: string, candidateStartMs: number) => {
        const clip = draft.clips.find((item) => item.id === clipId);
        if (!clip) return;
        const snapped = snapEnabled
            ? computeSnap({
                  candidateMs: candidateStartMs,
                  playheadMs,
                  clips: draft.clips,
                  excludeClipId: clipId,
                  pxPerMs,
                  thresholdPx: SNAP_THRESHOLD_PX,
                  enabled: true,
              })
            : { snappedMs: candidateStartMs, targets: [] };
        const nextStartMs = Math.max(0, Math.round(snapped.snappedMs));
        const result = canPlaceAt({
            trackId: clip.trackId,
            startMs: nextStartMs,
            durationMs: clip.durationMs,
            excludeClipId: clipId,
            clips: draft.clips,
        });
        if (!result.ok) return;
        updateClip(clipId, { startMs: nextStartMs });
    };

    // 裁剪统一基于拖动起点快照计算，避免“当前值 + 累计 delta”造成的漂移与越界。
    const trimClipStart = (clipId: string, deltaMs: number, original: { startMs: number; durationMs: number; sourceStartMs: number }) => {
        const clip = draft.clips.find((item) => item.id === clipId);
        if (!clip) return;
        const rightEdgeMs = original.startMs + original.durationMs;
        // 向左延长最多到源文件起点：时间轴起点不能早于 original.start - sourceStart。
        const minStartMs = clip.sourceStartMs === undefined ? 0 : Math.max(0, original.startMs - original.sourceStartMs);
        const newStartMs = Math.max(minStartMs, Math.min(rightEdgeMs - MIN_CLIP_DURATION_MS, original.startMs + deltaMs));
        const newDurationMs = rightEdgeMs - newStartMs;
        // 源内裁剪：sourceStart 必须落在 [0, sourceDuration - newDuration]，右缘不越源。
        const sourceDurationMs = clip.sourceDurationMs;
        let sourceStartMs = original.sourceStartMs + (newStartMs - original.startMs);
        if (sourceDurationMs !== undefined) {
            sourceStartMs = Math.max(0, Math.min(Math.max(0, sourceDurationMs - newDurationMs), sourceStartMs));
        }
        const collision = canPlaceAt({
            trackId: clip.trackId,
            startMs: newStartMs,
            durationMs: newDurationMs,
            excludeClipId: clipId,
            clips: draft.clips,
        });
        if (!collision.ok) return;
        updateClip(clipId, {
            startMs: Math.round(newStartMs),
            durationMs: Math.round(newDurationMs),
            ...(clip.sourceStartMs !== undefined ? { sourceStartMs: Math.round(sourceStartMs) } : {}),
        });
    };

    const trimClipEnd = (clipId: string, deltaMs: number, original: { startMs: number; durationMs: number }) => {
        const clip = draft.clips.find((item) => item.id === clipId);
        if (!clip) return;
        const maxDurationMs = clip.sourceDurationMs !== undefined && clip.sourceStartMs !== undefined ? Math.max(0, clip.sourceDurationMs - clip.sourceStartMs) : undefined;
        const maxDuration = clampClipDurationByNeighbors({
            clipId,
            startMs: original.startMs,
            requestedDurationMs: original.durationMs + deltaMs,
            trackId: clip.trackId,
            clips: draft.clips,
            maxDurationMs,
        });
        const newDurationMs = Math.max(MIN_CLIP_DURATION_MS, maxDuration);
        updateClip(clipId, { durationMs: Math.round(newDurationMs) });
    };

    const handleClipPointerDown = (event: React.PointerEvent<HTMLDivElement>, clipId: string, mode: ClipDragMode) => {
        const clip = draft.clips.find((item) => item.id === clipId);
        if (!clip) return;
        event.preventDefault();
        event.stopPropagation();
        if (draft.tracks.some((track) => track.id === clip.trackId && track.locked)) return;
        if (event.ctrlKey || event.metaKey) {
            setSelection((current) => {
                const next = new Set(current);
                if (next.has(clipId)) next.delete(clipId);
                else next.add(clipId);
                return next;
            });
            return;
        }
        if (event.shiftKey && selection.size) {
            const anchor = draft.clips.find((item) => item.id === selection.values().next().value);
            if (anchor && anchor.trackId === clip.trackId) {
                const range = new Set([anchor.id]);
                for (const item of draft.clips) {
                    if (item.trackId === clip.trackId && item.startMs >= Math.min(anchor.startMs, clip.startMs)
                        && item.startMs <= Math.max(anchor.startMs, clip.startMs)) range.add(item.id);
                }
                setSelection(range);
                return;
            }
        }
        (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
        setSelectedClipId(clipId);
        if (mode === "move") {
            dragRef.current = { mode, clipId, startClientX: event.clientX, originalStartMs: clip.startMs };
        } else if (mode === "trim-start") {
            dragRef.current = {
                mode,
                clipId,
                startClientX: event.clientX,
                originalStartMs: clip.startMs,
                originalDurationMs: clip.durationMs,
                originalSourceStartMs: clip.sourceStartMs || 0,
            };
        } else {
            dragRef.current = { mode, clipId, startClientX: event.clientX, originalStartMs: clip.startMs, originalDurationMs: clip.durationMs };
        }
    };

    const handleClipPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
        const drag = dragRef.current;
        if (!drag) return;
        if (!event.isPrimary) return;
        const deltaMs = Math.round((event.clientX - drag.startClientX) / Math.max(pxPerMs, 1e-6));
        if (drag.mode === "move") {
            moveClip(drag.clipId, drag.originalStartMs + deltaMs);
        } else if (drag.mode === "trim-start") {
            trimClipStart(drag.clipId, deltaMs, {
                startMs: drag.originalStartMs,
                durationMs: drag.originalDurationMs,
                sourceStartMs: drag.originalSourceStartMs,
            });
        } else {
            trimClipEnd(drag.clipId, deltaMs, {
                startMs: drag.originalStartMs,
                durationMs: drag.originalDurationMs,
            });
        }
    };

    const handleClipPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
        dragRef.current = null;
        try {
            (event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId);
        } catch {
            // 指针已释放或未捕获时忽略
        }
    };

    const deleteSelectedClip = () => {
        if (!selection.size) return;
        const locked = new Set(draft.tracks.filter((track) => track.locked).map((track) => track.id));
        if (draft.clips.some((clip) => selection.has(clip.id) && locked.has(clip.trackId))) return;
        setPreviewPlaying(false);
        const clips = draft.clips.filter((clip) => !selection.has(clip.id));
        setPlayheadMs((ms) => Math.min(ms, clips.reduce((end, clip) => Math.max(end, clip.startMs + clip.durationMs), 0)));
        applyDraft((current) => ({ ...current, clips }));
        setSelectedClipId(null);
    };

    const tightenTrack = (rippleDelete: boolean) => {
        const target = draft.clips.find((clip) => clip.id === selectedClipId);
        if (!target || draft.tracks.some((track) => track.id === target.trackId && track.locked)) return;
        try {
            const clips = closeTimelineGaps(draft.clips, target, rippleDelete);
            if (clips === draft.clips) return message.info("此轨已无空隙");
            setPreviewPlaying(false);
            applyDraft((current) => ({ ...current, clips }));
            const endMs = clips.reduce((max, clip) => Math.max(max, clip.startMs + clip.durationMs), 0);
            setPlayheadMs(clips.find((clip) => clip.id === selectedClipId)?.startMs ?? Math.min(target.startMs, endMs));
            if (rippleDelete) setSelectedClipId(null);
        } catch (error) {
            message.warning(error instanceof Error ? error.message : "当前轨道无法调整");
        }
    };

    const addNodeToTimeline = (targetNode: CanvasNodeData) => {
        const kind = targetNode.type === "video" ? "video" : targetNode.type === "audio" ? "audio" : null;
        if (!kind) return;
        const trackId = kind === "video" ? DEFAULT_VIDEO_TRACK_ID : DEFAULT_AUDIO_TRACK_ID;
        const targetTrack = draft.tracks.find((track) => track.id === trackId);
        if (!targetTrack || targetTrack.locked) {
            message.warning(kind === "video" ? "视频轨已锁定或不存在" : "音频轨已锁定或不存在");
            return;
        }
        const durationMs = targetNode.metadata?.durationMs && targetNode.metadata.durationMs > 0 ? Math.round(targetNode.metadata.durationMs) : 4_000;
        const placement = findNearestAvailablePlacement({
            targetStartMs: playheadMs,
            durationMs,
            trackId,
            clips: draft.clips,
        });
        // 找不到可用空隙时（目标位置冲突且无足够间隙）回退到轨道末尾追加，避免片段重叠破坏后续放置/导出。
        const startMs = placement.fits ? placement.startMs : draft.clips.filter((item) => item.trackId === trackId).reduce((max, item) => Math.max(max, item.startMs + item.durationMs), 0);
        const clip: TimelineClip = {
            id: `clip-${targetNode.id}-${Date.now()}`,
            kind,
            nodeId: targetNode.id,
            trackId,
            startMs,
            durationMs,
            title: targetNode.title || (kind === "video" ? "视频片段" : "音频片段"),
            sourceStartMs: 0,
            sourceDurationMs: durationMs,
            ...(kind === "audio" ? { volume: 1, fadeInMs: 0, fadeOutMs: 0 } : {}),
        };
        const subtitles = kind === "video" && !draft.tracks.some((track) => track.kind === "subtitle" && track.locked)
            ? subtitlesForVideoClip(clip, targetNode.metadata?.subtitleEntries ?? []) : [];
        applyDraft((current) => ({ ...current, clips: [...current.clips, clip, ...subtitles] }));
        setSelectedClipId(clip.id);
        message.success(`已添加「${clip.title}」到时间线`);
    };

    // 把“添加节点”能力暴露给页面层（素材库/本地上传创建节点后回填到草稿）。
    useEffect(() => {
        if (!addNodeToTimelineRef) return;
        addNodeToTimelineRef.current = addNodeToTimeline;
        return () => {
            addNodeToTimelineRef.current = null;
        };
    }, [addNodeToTimeline, addNodeToTimelineRef]);

    // 直连媒体（仅时间线作用域，不落画布）：素材库/项目资产/本地上传直接入轨。
    const addDirectMediaToTimeline = (media: TimelineDirectMedia) => {
        const kind = media.kind === "video" ? "video" : media.kind === "audio" ? "audio" : null;
        if (!kind) {
            message.info("图片/文本素材暂不支持直接入轨，请先在画布中添加节点");
            return;
        }
        const trackId = kind === "video" ? DEFAULT_VIDEO_TRACK_ID : DEFAULT_AUDIO_TRACK_ID;
        const targetTrack = draft.tracks.find((track) => track.id === trackId);
        if (!targetTrack || targetTrack.locked) {
            message.warning(kind === "video" ? "视频轨已锁定或不存在" : "音频轨已锁定或不存在");
            return;
        }
        const durationMs = media.durationMs && media.durationMs > 0 ? Math.round(media.durationMs) : 4_000;
        const placement = findNearestAvailablePlacement({
            targetStartMs: playheadMs,
            durationMs,
            trackId,
            clips: draft.clips,
        });
        const clip: TimelineClip = {
            id: `clip-media-${media.id}-${Date.now()}`,
            kind,
            nodeId: `timeline-media-${media.id}-${Date.now()}`,
            trackId,
            startMs: placement.startMs,
            durationMs,
            title: media.title || (kind === "video" ? "视频片段" : "音频片段"),
            sourceStartMs: 0,
            sourceDurationMs: durationMs,
            directMedia: media,
            ...(kind === "audio" ? { volume: 1, fadeInMs: 0, fadeOutMs: 0 } : {}),
        };
        applyDraft((current) => ({ ...current, clips: [...current.clips, clip] }));
        setSelectedClipId(clip.id);
        message.success(`已添加「${clip.title}」到时间线`);
    };

    // 把“直连媒体入轨”能力暴露给页面层（时间线作用域插入不重复落画布）。
    useEffect(() => {
        if (!addMediaToTimelineRef) return;
        addMediaToTimelineRef.current = addDirectMediaToTimeline;
        return () => {
            addMediaToTimelineRef.current = null;
        };
    }, [addDirectMediaToTimeline, addMediaToTimelineRef]);

    // 播放头处分割：把视频/音频片段切成两段，右段源内起点整体后移，保持源文件内容连续。
    const splitClipAtPlayhead = () => {
        const clip = draft.clips.find((item) => (!selectedClipId || item.id === selectedClipId) &&
            (item.kind === "video" || item.kind === "audio") && playheadMs > item.startMs && playheadMs < item.startMs + item.durationMs &&
            !draft.tracks.some((track) => track.id === item.trackId && track.locked));
        if (!clip) {
            message.info("请先将播放头移动到片段内部，再执行分割");
            return;
        }
        const cutMs = playheadMs - clip.startMs;
        if (cutMs < MIN_CLIP_DURATION_MS || clip.durationMs - cutMs < MIN_CLIP_DURATION_MS) {
            message.warning("分割点太靠近片段边缘");
            return;
        }
        const left: TimelineClip = { ...clip, id: `${clip.id}-left-${Date.now()}`, durationMs: Math.round(cutMs),
            fadeInMs: Math.min(clip.fadeInMs ?? 0, cutMs), fadeOutMs: 0 };
        const right: TimelineClip = {
            ...clip,
            id: `${clip.id}-right-${Date.now()}`,
            startMs: playheadMs,
            durationMs: Math.round(clip.durationMs - cutMs),
            sourceStartMs: (clip.sourceStartMs || 0) + Math.round(cutMs),
            // Both halves still refer to the same source file.
            sourceDurationMs: clip.sourceDurationMs ?? (clip.sourceStartMs ?? 0) + clip.durationMs,
            fadeInMs: 0,
            fadeOutMs: Math.min(clip.fadeOutMs ?? 0, clip.durationMs - cutMs),
        };
        applyDraft((current) => ({ ...current, clips: [...current.clips.filter((item) => item.id !== clip.id), left, right] }));
        setSelectedClipId(left.id);
        message.success("已在播放头处分割片段");
    };

    const handleLocalUpload = async (files: FileList | null) => {
        const list = files ? Array.from(files) : [];
        if (!list.length) return;
        const medias = await onUploadLocalFiles(list);
        for (const media of medias) addDirectMediaToTimeline(media);
    };

    const handleClose = () => {
        if (saving || finalizingExportRef.current) return;
        exportControllerRef.current?.abort();
        onClose();
    };

    const handleSave = async () => {
        if (saving) return;
        if (exportControllerRef.current) return;
        const videos = new Map<string, TimelineClip[]>();
        for (const clip of draft.clips) {
            if (clip.kind !== "video") continue;
            const group = videos.get(clip.nodeId) ?? [];
            group.push(clip);
            videos.set(clip.nodeId, group);
        }
        const normalized = normalizeTimelineProject({
            ...draft,
            subtitleSourceIds: [...videos.keys()],
            updatedAt: new Date().toISOString(),
        });
        setSaving(true);
        const error = await runTimelineDialogSaveAttempt(async () => {
            await onSave(normalized);
            // A cut can omit source captions or repeat them. Only a single
            // untrimmed clip can round-trip the transcript without loss.
            for (const [nodeId, group] of videos) {
                const video = group[0];
                if (group.length !== 1 || video.directMedia || video.sourceStartMs) continue;
                const node = nodes.find((item) => item.id === nodeId);
                if (!node?.metadata?.subtitleEntries?.length) continue;
                const length = node.metadata.durationMs || video.sourceDurationMs;
                if (!length || video.durationMs !== length) continue;
                const entries = buildSubtitleEntriesForNode(nodeId, normalized);
                if (entries.some((entry) => entry.endMs > length || entry.startMs >= entry.endMs)) continue;
                if (JSON.stringify(entries) !== JSON.stringify(node.metadata.subtitleEntries)) onSaveSubtitles(nodeId, entries);
            }
        }, onClose);
        if (error) message.error(error instanceof Error ? error.message : "时间线保存失败，请重试");
        setSaving(false);
    };

    // 组装导出：把当前草稿按片段顺序合成一个 MP4 Blob（导出下载与生成新片段共用）。
    const runExport = async (): Promise<Blob> => {
        if (exportControllerRef.current) throw new Error("正在导出，请等待当前操作完成");
        const mediaClips = getVisibleMediaClips(draft);
        if (!mediaClips.length) throw new Error("时间线没有可渲染的媒体片段");
        const sources: TimelineRenderSource[] = [];
        for (const clip of mediaClips) {
            const sourceNode = nodes.find((item) => item.id === clip.nodeId);
            const media = clip.directMedia;
            if (sources.some((source) => source.nodeId === clip.nodeId)) continue;
            if (!sourceNode && !media) throw new Error("找不到素材：" + (clip.title || clip.nodeId));
            sources.push({
                nodeId: clip.nodeId,
                fileName: "input-" + sources.length + ".mp4",
                durationMs: clip.sourceDurationMs || clip.durationMs,
                storageKey: media ? media.storageKey : sourceNode?.metadata?.storageKey,
                url: media ? media.url || media.dataUrl || media.content : sourceNode?.metadata?.content || undefined,
            });
        }
        if (!sources.length) throw new Error("找不到素材");
        setExporting(true);
        const controller = new AbortController();
        exportControllerRef.current = controller;
        setExportPercent(0);
        setExportDetail("准备导出");
        try {
            return await exportTimelineToMp4(normalizeTimelineProject(draft), sources, {
                signal: controller.signal,
                onProgress: ({ percent, detail }) => {
                    setExportPercent(percent);
                    setExportDetail(detail);
                },
            });
        } finally {
            if (controller.signal.aborted) throw new DOMException("导出已取消", "AbortError");
        }
    };

    const finishExport = () => {
        exportControllerRef.current = null;
        finalizingExportRef.current = false;
        setExporting(false);
        setFinalizingExport(false);
        setExportPercent(0);
        setExportDetail("");
    };

    const beginExportFinalization = () => {
        finalizingExportRef.current = true;
        setFinalizingExport(true);
    };

    const handleNativeExport = async (action: "project" | "subtitles" | "mp4" | "normalize" | "insert") => {
        if (exportControllerRef.current) return;
        const controller = new AbortController();
        exportControllerRef.current = controller;
        setExporting(true);
        setExportPercent(0);
        try {
            if (action === "subtitles") {
                if (desktop?.SaveTimelineSubtitles) {
                    setExportDetail("正在保存字幕");
                    beginExportFinalization();
                    if (await desktop.SaveTimelineSubtitles({ ...draft, clips: getOrderedSubtitleClips(draft) })) message.success("字幕已导出");
                    return;
                }
                const srt = buildSubtitleSrt(getOrderedSubtitleClips(draft));
                if (!srt) throw new Error("没有可导出的字幕");
                beginExportFinalization();
                setExportDetail("正在保存字幕");
                const saved = await saveOwnedOrBrowserBlob("时间线字幕.srt", new Blob([srt], { type: "application/x-subrip;charset=utf-8" }));
                if (saved === "saved") message.success("字幕已导出");
                return;
            }
            const media = getVisibleMediaClips(draft);
            const byId = new Map(nodes.map((item) => [item.id, item]));
            const clips = media.map((clip) => {
                if (clip.kind === "subtitle") throw new Error("字幕不能用作原始媒体");
                const source = clip.directMedia ?? byId.get(clip.nodeId)?.metadata;
                const id = ownedResourceIdFromMediaRef(source?.storageKey, clip.directMedia?.url || source?.content);
                if (!id) throw new Error(`请先将「${clip.title || "未入库素材"}」保存到本机，或使用浏览器导出`);
                return { ...clip, directMedia: { id: clip.nodeId, storageKey: resourceStorageKey(id), kind: clip.kind, title: "" } };
            });
            const timeline = normalizeTimelineProject({ ...draft, clips: [...clips, ...getOrderedSubtitleClips(draft)] });
            if (action === "project" && savePackage) {
                beginExportFinalization();
                setExportDetail("正在打包剪辑工程和本机原件");
                if (await savePackage(timeline)) message.success("工程包已保存。解压后导入 FCPXML，如素材离线，请重连 Media 文件夹。");
                return;
            }
            if (!projectId || !nativeRender || action === "project") throw new Error("当前窗口未启用本机导出");
            const normalizeLoudness = action === "normalize";
            const session = beginLocalExecutorSession(projectId, { controller, getLiveProjectId: () => projectId });
            const frozenInputKey = localExecutorFrozenInputKey([projectId, timeline, action]);
            const clientOperationId = nextLocalExecutorClientOperationId(renderIntent.current, frozenInputKey);
            renderIntent.current = { clientOperationId, frozenInputKey };
            setExportDetail("正在提交本机渲染任务");
            const { result } = await runOwnedTimelineRender({
                session, projectId, timeline, clientOperationId, normalizeLoudness,
                onCreated(task) {
                    renderIntent.current = { clientOperationId, frozenInputKey, submittedTaskId: task.id };
                    controller.signal.addEventListener("abort", () => {
                        void cancelGenerationTask(task.id, session.expectedScope).catch(() => message.warning("未确认取消，请在任务中心核对"));
                    }, { once: true });
                },
                onTaskUpdate(task) {
                    setExportDetail(task.stage || "正在本机渲染");
                    setExportPercent(task.progress || 0);
                },
            });
            beginExportFinalization();
            if (action === "insert" && onAttachRenderedVideo) {
                setExportDetail("正在关联本机成片");
                const created = await onAttachRenderedVideo(result, (node.title || "成片") + "-新片段");
                if (created) message.success("本机成片已加入画布");
                return;
            }
            setExportDetail("正在保存成片");
            const saved = await downloadOwnedOrBrowserMedia({ resourceId: result.resourceId, fileName: (node.title || "成片") + ".mp4" });
            if (saved === "saved") message.success("成片导出完成");
        } catch (error) {
            if (!controller.signal.aborted) message.error(error instanceof Error ? error.message : "导出失败");
        } finally {
            finishExport();
        }
    };

    const handleExport = async () => {
        if (exportControllerRef.current) return;
        const expectedScope = captureUserScope();
        try {
            const blob = await runExport();
            beginExportFinalization();
            setExportDetail("正在保存成片");
            const saved = await saveOwnedOrBrowserVideoBlob((node.title || "成片") + ".mp4", blob, expectedScope);
            if (saved === "saved") message.success("成片导出完成");
        } catch (error) {
            if (!(error instanceof DOMException && error.name === "AbortError")) message.error(error instanceof Error ? error.message : "导出失败");
        } finally {
            finishExport();
        }
    };

    // 组装能力闭环：合成结果不落地下载，而是作为新视频节点放回画布，可继续编辑字幕与样式。
    const handleCreateAssembledNode = async () => {
        if (exportControllerRef.current) return;
        if (nativeRender && onAttachRenderedVideo) return handleNativeExport("insert");
        try {
            const blob = await runExport();
            beginExportFinalization();
            setExportDetail("正在保存新片段");
            const created = await onCreateAssembledNode(blob, (node.title || "成片") + "-新片段");
            if (created) message.success("已生成新视频片段并放到画布，可继续编辑字幕与样式");
        } catch (error) {
            if (!(error instanceof DOMException && error.name === "AbortError")) message.error(error instanceof Error ? error.message : "生成新片段失败");
        } finally {
            finishExport();
        }
    };

    const addableNodes = nodes.filter((item) => (item.type === "video" || item.type === "audio") && Boolean(item.metadata?.content || item.metadata?.storageKey) && !isNodeInTimeline(item.id, draft));

    const selectedSubtitleClip = selectedClipId ? draft.clips.find((clip) => clip.id === selectedClipId && clip.kind === "subtitle") || null : null;
    const selectedMediaClip = selectedClipId ? draft.clips.find((clip) => clip.id === selectedClipId && (clip.kind === "video" || clip.kind === "audio")) || null : null;
    const selectedMediaSourceDurationMs = selectedMediaClip?.sourceDurationMs;
    const selectedMediaMaxDurationMs = selectedMediaSourceDurationMs !== undefined ? Math.max(MIN_CLIP_DURATION_MS, selectedMediaSourceDurationMs - (selectedMediaClip?.sourceStartMs || 0)) : 3_600_000;
    const selectedMediaMaxSourceStartMs = selectedMediaSourceDurationMs !== undefined ? Math.max(0, selectedMediaSourceDurationMs - (selectedMediaClip?.durationMs || 0)) : 3_600_000;
    const previewClips = useMemo(() => {
        const tracks = new Map(draft.tracks.map((track) => [track.id, track]));
        return draft.clips.filter((clip) => tracks.get(clip.trackId)?.visible !== false).map((clip) =>
            tracks.get(clip.trackId)?.muted ? { ...clip, volume: 0 } : clip);
    }, [draft]);
    const hasVideoClips = previewClips.some((clip) => clip.kind === "video");
    const togglePreview = useCallback(() => setPreviewPlaying((playing) => !playing), []);

    // 时间线全局时间 → 视频节点本地时间：以该节点视频片段起点为 0 基准重建 SrtEntry。
    const buildSubtitleEntriesForNode = (subNodeId: string, source: TimelineProject = draft): SrtEntry[] => {
        const currentNode = nodes.find((item) => item.id === subNodeId);
        if ((currentNode?.metadata?.subtitleEntries?.length ?? 0) === 0) return [];
        const videoClip = source.clips.find((clip) => clip.nodeId === subNodeId && clip.kind === "video");
        const baseMs = videoClip?.startMs ?? 0;
        return source.clips
            .filter((clip) => clip.nodeId === subNodeId && clip.kind === "subtitle" && Boolean(clip.text))
            .sort((a, b) => a.startMs - b.startMs)
            .map((clip, index) => ({
                index: index + 1,
                startMs: Math.max(0, Math.round(clip.startMs - baseMs)),
                endMs: Math.max(0, Math.round(clip.startMs + clip.durationMs - baseMs)),
                text: (clip.text || "").trim(),
            }));
    };

    const trackLabel = (trackId: string) => draft.tracks.find((track) => track.id === trackId)?.label || trackId;
    const renderTrackRow = (trackId: string, label: string) => {
        const clips = draft.clips.filter((clip) => clip.trackId === trackId).sort((a, b) => a.startMs - b.startMs);
        return (
            <div key={trackId} className="relative border-b" style={{ height: TRACK_ROW_HEIGHT, borderColor: theme.timeline.trackBorder, background: theme.timeline.trackFill }}>
                {clips.map((clip) => {
                    const isSelected = selection.has(clip.id);
                    const left = Math.round(clip.startMs * pxPerMs);
                    const width = Math.max(8, Math.round(clip.durationMs * pxPerMs));
                    const isSubtitle = clip.kind === "subtitle";
                    const clipFill = isSubtitle ? theme.timeline.clipSubtitle : clip.kind === "audio" ? theme.timeline.clipAudio : theme.timeline.clipVideo;
                    return (
                        <div
                            key={clip.id}
                            data-timeline-clip-id={clip.id}
                            data-timeline-clip-kind={clip.kind}
                            data-selected={isSelected}
                            data-timeline-clip-node-id={clip.nodeId}
                            className={`absolute top-1 flex h-[calc(100%-8px)] cursor-grab touch-none select-none items-center overflow-hidden rounded-md border text-xs leading-none active:cursor-grabbing`}
                            style={{
                                left,
                                width,
                                background: isSelected ? theme.accent.primary : clipFill,
                                borderColor: isSelected ? theme.timeline.clipSelectedBorder : theme.timeline.trackBorder,
                                color: isSelected ? theme.accent.onPrimary : theme.node.text,
                            }}
                            onPointerDown={(event) => handleClipPointerDown(event, clip.id, "move")}
                            onPointerMove={handleClipPointerMove}
                            onPointerUp={handleClipPointerUp}
                            onPointerCancel={handleClipPointerUp}
                            onClick={(event) => event.stopPropagation()}
                            title={`${clip.title || label} · ${formatTimelineTime(clip.startMs)}~${formatTimelineTime(clip.startMs + clip.durationMs)} · Ctrl / ⌘ 多选，Shift 选择同轨范围`}
                        >
                            {!isSubtitle ? (
                                <div
                                    className="absolute bottom-0 left-0 top-0 w-2 cursor-ew-resize opacity-0 hover:opacity-100"
                                    style={{ background: theme.timeline.handle }}
                                    onPointerDown={(event) => handleClipPointerDown(event, clip.id, "trim-start")}
                                />
                            ) : null}
                            <span className="pointer-events-none min-w-0 flex-1 truncate px-2">{clip.title || trackLabel(clip.trackId)}</span>
                            {!isSubtitle ? (
                                <div className="absolute bottom-0 right-0 top-0 w-2 cursor-ew-resize opacity-0 hover:opacity-100" style={{ background: theme.timeline.handle }} onPointerDown={(event) => handleClipPointerDown(event, clip.id, "trim-end")} />
                            ) : null}
                        </div>
                    );
                })}
                <div className="pointer-events-none absolute inset-y-0" style={{ left: Math.round(playheadMs * pxPerMs), width: 2, background: theme.timeline.playhead }} />
            </div>
        );
    };

    const title = (
        <div className="flex min-w-0 items-center gap-2.5 pr-10">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg" style={{ background: theme.accent.primarySoft, color: theme.accent.primary }}>
                <Clapperboard className="size-4" />
            </span>
            <div className="min-w-0">
                <div className="truncate text-[var(--fs-heading-lg)] font-semibold leading-6 tracking-[-0.02em]">多轨时间线</div>
            </div>
        </div>
    );

    return (
        <AppModal
            className="canvas-timeline-dialog"
            title={title}
            open={open}
            centered
            footer={null}
            // Keep the desktop LibTV proportions while allowing the editor to
            // remain usable on narrow screens instead of rendering a clipped
            // fixed-width modal.
            width="min(1360px, calc(100vw - 32px))"
            destroyOnHidden
            onCancel={handleClose}
            afterOpenChange={(visible) => {
                if (visible) ensureToolbarObserved();
            }}
            flush
        >
            <div className="media-editor-body timeline-editor-body flex flex-col text-sm" style={{ color: theme.node.text }}>
                <div ref={toolbarRef} className="canvas-timeline-toolbar media-editor-toolbar flex flex-wrap items-center gap-2" style={{ borderColor: theme.toolbar.border, background: theme.toolbar.panel }}>
                    <span className="min-w-24 rounded-md border px-2 py-1 text-xs font-semibold tabular-nums" style={{ borderColor: theme.toolbar.border, background: theme.node.fill, color: theme.accent.primary }}>
                        {formatTimelineTime(playheadMs)}
                    </span>
                    <Tooltip title={snapEnabled ? "关闭吸附" : "开启吸附"}>
                        <Button size="small" icon={<Scissors className="size-3.5" />} onClick={() => setSnapEnabled((value) => !value)}>
                            {snapEnabled ? "吸附开" : "吸附关"}
                        </Button>
                    </Tooltip>
                    <Button size="small" aria-label="缩小时间线" title="缩小时间线" icon={<ZoomOut className="size-3.5" />} onClick={() => setZoomLevel((value) => zoomOut(value))} />
                    <Button size="small" aria-label="放大时间线" title="放大时间线" icon={<ZoomIn className="size-3.5" />} onClick={() => setZoomLevel((value) => zoomIn(value))} />
                    <Button size="small" icon={<Maximize2 className="size-3.5" />} onClick={() => setZoomLevel(getFitTimelineZoom(durationMs, viewportWidth))}>
                        适应
                    </Button>
                    {addGroupCollapsed ? (
                        <Dropdown
                            trigger={["click"]}
                            placement="bottomLeft"
                            menu={{
                                items: [
                                    ...(addableNodes.length
                                        ? [
                                              {
                                                  key: "add",
                                                  label: "添加素材",
                                                  icon: <Plus className="size-3.5" />,
                                                  children: addableNodes.map((item) => ({
                                                      key: item.id,
                                                      label: (
                                                          <span className="inline-flex max-w-56 items-center gap-2 truncate">
                                                              {item.type === "video" ? <Video className="size-3.5" /> : <Music2 className="size-3.5" />}
                                                              {item.title || "未命名素材"}
                                                          </span>
                                                      ),
                                                      onClick: () => addNodeToTimeline(item),
                                                  })),
                                              },
                                          ]
                                        : []),
                                    { key: "upload", label: "上传本地", icon: <Upload className="size-3.5" />, onClick: () => uploadInputRef.current?.click() },
                                    { key: "library", label: "素材库", icon: <Library className="size-3.5" />, disabled: !onOpenAssetLibrary, onClick: () => onOpenAssetLibrary?.() },
                                    { key: "assets", label: "项目资产", icon: <FolderOpen className="size-3.5" />, disabled: !onOpenProjectAssets, onClick: () => onOpenProjectAssets?.() },
                                ],
                            }}
                        >
                            <span ref={moreBtnRef}>
                                <Button size="small" icon={<MoreHorizontal className="size-3.5" />}>
                                    更多
                                </Button>
                            </span>
                        </Dropdown>
                    ) : (
                        <>
                            <Dropdown
                                trigger={["click"]}
                                placement="bottomLeft"
                                disabled={!addableNodes.length}
                                menu={{
                                    items: addableNodes.map((item) => ({
                                        key: item.id,
                                        label: (
                                            <span className="inline-flex max-w-56 items-center gap-2 truncate">
                                                {item.type === "video" ? <Video className="size-3.5" /> : <Music2 className="size-3.5" />}
                                                {item.title || "未命名素材"}
                                            </span>
                                        ),
                                        onClick: () => addNodeToTimeline(item),
                                    })),
                                }}
                            >
                                <Button size="small" icon={<Plus className="size-3.5" />} disabled={!addableNodes.length}>
                                    添加素材
                                </Button>
                            </Dropdown>
                            <Button size="small" icon={<Upload className="size-3.5" />} onClick={() => uploadInputRef.current?.click()}>
                                上传本地
                            </Button>
                            <Button size="small" icon={<Library className="size-3.5" />} disabled={!onOpenAssetLibrary} onClick={() => onOpenAssetLibrary?.()}>
                                素材库
                            </Button>
                            <Button size="small" icon={<FolderOpen className="size-3.5" />} disabled={!onOpenProjectAssets} onClick={() => onOpenProjectAssets?.()}>
                                项目资产
                            </Button>
                        </>
                    )}
                    <div ref={addGroupProbeRef} aria-hidden="true" className="invisible pointer-events-none absolute left-0 top-0 flex items-center gap-2">
                        <Dropdown trigger={["click"]} placement="bottomLeft" disabled={!addableNodes.length} menu={{ items: [] }}>
                            <Button size="small" icon={<Plus className="size-3.5" />}>
                                添加素材
                            </Button>
                        </Dropdown>
                        <Button size="small" icon={<Upload className="size-3.5" />}>
                            上传本地
                        </Button>
                        <Button size="small" icon={<Library className="size-3.5" />}>
                            素材库
                        </Button>
                        <Button size="small" icon={<FolderOpen className="size-3.5" />}>
                            项目资产
                        </Button>
                    </div>
                    <input
                        ref={uploadInputRef}
                        type="file"
                        accept="video/*,audio/mpeg,audio/wav,audio/x-wav,.mp3,.wav"
                        multiple
                        className="hidden"
                        onChange={(event) => {
                            void handleLocalUpload(event.target.files);
                            event.target.value = "";
                        }}
                    />
                    <Button size="small" disabled={selection.size > 1} icon={<Scissors className="size-3.5" />} onClick={splitClipAtPlayhead}>
                        分割
                    </Button>
                    <Button size="small" danger icon={<Trash2 className="size-3.5" />} disabled={!selection.size} onClick={deleteSelectedClip}>
                        {selection.size > 1 ? `删除 ${selection.size} 个片段` : "删除片段"}
                    </Button>
                    <Dropdown trigger={["click"]} disabled={saving || exporting} menu={{ items: [
                        { key: "undo", label: "撤销", disabled: !canUndo(history), onClick: () => navigateHistory("undo") },
                        { key: "redo", label: "重做", disabled: !canRedo(history), onClick: () => navigateHistory("redo") },
                        { type: "divider" },
                        { key: "ripple", label: "波纹删除（仅所选轨道）", disabled: !selectedMediaClip, onClick: () => tightenTrack(true) },
                        { key: "compact", label: "收紧所选轨道全部空隙", disabled: !selectedMediaClip, onClick: () => tightenTrack(false) },
                    ] }}>
                        <Button size="small">编辑</Button>
                    </Dropdown>
                </div>

                <CanvasTimelinePreview clips={previewClips} nodes={nodes} playheadMs={playheadMs} playing={previewPlaying} theme={theme} onTogglePlay={togglePreview} onPlayheadChange={setPlayheadMs} />

                <div className="timeline-editor-tracks flex min-h-0 flex-1">
                    <div className="flex w-44 shrink-0 flex-col border-r" style={{ borderColor: theme.toolbar.border, background: theme.toolbar.panel }}>
                        <div className="shrink-0 border-b" style={{ height: 32, borderColor: theme.toolbar.border }} />
                        {draft.tracks
                            .slice()
                            .sort((a, b) => a.order - b.order)
                            .map((track) => (
                                <div key={track.id} className="flex items-center gap-2 border-b px-3" style={{ height: TRACK_ROW_HEIGHT, borderColor: theme.toolbar.border }}>
                                    <span className="grid size-6 shrink-0 place-items-center rounded-md text-xs font-semibold" style={{ background: theme.accent.primarySoft, color: theme.accent.primary }}>
                                        {track.kind === "video" ? "V" : track.kind === "audio" ? "A" : "S"}
                                    </span>
                                    <span className="min-w-0 flex-1 truncate text-xs">{track.label}</span>
                                    {track.kind === "audio" || track.kind === "video" ? (
                                        <button type="button" className="rounded px-1 py-0.5 text-xs hover:bg-foreground/10 aria-pressed:text-primary"
                                            disabled={saving || exporting || track.locked}
                                            aria-label={`${track.label}${track.muted ? "取消静音" : "静音"}`} aria-pressed={Boolean(track.muted)}
                                            onClick={() => applyDraft((current) => ({ ...current, tracks: current.tracks.map((item) =>
                                                item.id === track.id ? { ...item, muted: !item.muted } : item) }))}>
                                            {track.muted ? "已静音" : "静音"}
                                        </button>
                                    ) : track.kind === "subtitle" ? (
                                        <button type="button" className="rounded px-1 py-0.5 text-xs hover:bg-foreground/10"
                                            disabled={saving || exporting || track.locked} aria-label={`${track.visible === false ? "显示" : "隐藏"}${track.label}`}
                                            onClick={() => applyDraft((current) => ({ ...current, tracks: current.tracks.map((item) =>
                                                item.id === track.id ? { ...item, visible: item.visible === false } : item) }))}>
                                            {track.visible === false ? "已隐藏" : "隐藏"}
                                        </button>
                                    ) : null}
                                    <button type="button" className="rounded p-1 opacity-70 hover:bg-foreground/10" disabled={saving || exporting}
                                        aria-label={`${track.locked ? "解锁" : "锁定"}${track.label}`} aria-pressed={Boolean(track.locked)}
                                        onClick={() => {
                                            if (draft.clips.some((clip) => selection.has(clip.id) && clip.trackId === track.id)) setSelectedClipId(null);
                                            applyDraft((current) => ({ ...current, tracks: current.tracks.map((item) => item.id === track.id ? { ...item, locked: !item.locked } : item) }));
                                        }}>
                                        {track.locked ? <Lock className="size-3" /> : <LockOpen className="size-3" />}
                                    </button>
                                </div>
                            ))}
                    </div>

                    <div ref={trackAreaRef} className="thin-scrollbar min-w-0 flex-1 overflow-auto" data-canvas-no-zoom>
                        <div ref={scrollRef} style={{ width: trackWidth }} className="min-h-full">
                            <CanvasTimelineRuler
                                pxPerMs={pxPerMs}
                                durationMs={durationMs}
                                playheadMs={playheadMs}
                                width={trackWidth}
                                theme={theme}
                                onSeek={(ms) => {
                                    setPreviewPlaying(false);
                                    setPlayheadMs(ms);
                                }}
                            />
                            {draft.tracks
                                .slice()
                                .sort((a, b) => a.order - b.order)
                                .map((track) => renderTrackRow(track.id, track.label))}
                        </div>
                    </div>
                </div>

                {exporting ? (
                    <div className="border-t px-4 py-2" style={{ borderColor: theme.toolbar.border, background: theme.toolbar.panel }}>
                        <Progress percent={exportPercent} size="small" format={() => exportDetail} />
                        <Button
                            size="small"
                            disabled={finalizingExport}
                            onClick={() => {
                                if (!finalizingExportRef.current) exportControllerRef.current?.abort();
                            }}
                        >
                            取消导出
                        </Button>
                    </div>
                ) : null}

                {selectedSubtitleClip ? (
                    <div className="border-t px-4 py-2.5" style={{ borderColor: theme.toolbar.border, background: theme.toolbar.panel }}>
                        <div className="mb-1.5 flex items-center gap-2 text-xs">
                            <span className="font-semibold" style={{ color: theme.accent.primary }}>
                                字幕编辑
                            </span>
                            <span className="opacity-45">分割或裁剪后的字幕仅保存到时间线，原片字幕保留</span>
                            {onOpenSubtitleDialog ? (
                                <Button size="small" className="ml-auto" icon={<Captions className="size-3.5" />} onClick={() => onOpenSubtitleDialog(selectedSubtitleClip.nodeId)}>
                                    精细编辑（SRT/高亮/样式）
                                </Button>
                            ) : null}
                        </div>
                        <div className="flex items-start gap-3">
                            <Input.TextArea autoSize={{ minRows: 1, maxRows: 3 }} value={selectedSubtitleClip.text || ""} placeholder="字幕文本" className="flex-1" onChange={(event) => updateClip(selectedSubtitleClip.id, { text: event.target.value })} />
                            <div className="flex shrink-0 items-center gap-1.5 text-xs">
                                <InputNumber size="small" min={0} step={100} value={selectedSubtitleClip.startMs} onChange={(startMs) => updateClip(selectedSubtitleClip.id, { startMs: startMs ?? 0 })} className="w-28" />
                                <span className="opacity-40">→</span>
                                <InputNumber
                                    size="small"
                                    min={0}
                                    step={100}
                                    value={selectedSubtitleClip.startMs + selectedSubtitleClip.durationMs}
                                    onChange={(endMs) => updateClip(selectedSubtitleClip.id, { durationMs: Math.max(MIN_CLIP_DURATION_MS, (endMs ?? 0) - selectedSubtitleClip.startMs) })}
                                    className="w-28"
                                />
                                <span className="opacity-40">毫秒</span>
                            </div>
                        </div>
                    </div>
                ) : null}

                {selectedMediaClip ? (
                    <div className="border-t px-4 py-2.5" style={{ borderColor: theme.toolbar.border, background: theme.toolbar.panel }}>
                        <div className="mb-1.5 flex items-center gap-2 text-xs">
                            <span className="font-semibold" style={{ color: theme.accent.primary }}>
                                片段编辑
                            </span>
                            <span className="min-w-0 flex-1 truncate opacity-45">{selectedMediaClip.title || trackLabel(selectedMediaClip.trackId)}</span>
                            <Button size="small" icon={<Scissors className="size-3.5" />} onClick={splitClipAtPlayhead}>
                                在播放头分割
                            </Button>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
                            <span className="opacity-50">起点</span>
                            <InputNumber
                                size="small"
                                min={0}
                                precision={0}
                                step={100}
                                className="w-28"
                                value={selectedMediaClip.startMs}
                                onChange={(value) => updateSelectedMediaNumbers({ startMs: value ?? selectedMediaClip.startMs })}
                            />
                            <span className="opacity-50">时长</span>
                            <InputNumber
                                size="small"
                                min={MIN_CLIP_DURATION_MS}
                                max={selectedMediaMaxDurationMs}
                                step={100}
                                className="w-28"
                                value={selectedMediaClip.durationMs}
                                onChange={(value) => updateSelectedMediaNumbers({ durationMs: Math.max(MIN_CLIP_DURATION_MS, Math.min(selectedMediaMaxDurationMs, value ?? selectedMediaClip.durationMs)) })}
                            />
                            <span className="opacity-50">源内起点</span>
                            <InputNumber
                                size="small"
                                min={0}
                                max={selectedMediaMaxSourceStartMs}
                                step={100}
                                className="w-28"
                                value={selectedMediaClip.sourceStartMs ?? 0}
                                onChange={(value) => updateSelectedMediaNumbers({ sourceStartMs: Math.max(0, Math.min(selectedMediaMaxSourceStartMs, value ?? (selectedMediaClip.sourceStartMs || 0))) })}
                            />
                            <span className="opacity-50">源内结束</span>
                            <span className="tabular-nums" style={{ color: theme.accent.primary }}>
                                {formatTimelineTime((selectedMediaClip.sourceStartMs || 0) + selectedMediaClip.durationMs)}
                            </span>
                            <span className="opacity-60">音量 %</span>
                            <InputNumber aria-label="片段音量百分比" size="small" min={0} max={100} step={5} className="w-20"
                                value={Math.round((selectedMediaClip.volume ?? 1) * 100)}
                                onChange={(value) => { if (value !== null) updateSelectedMediaNumbers({ volume: value / 100 }); }} />
                            {(["fadeInMs", "fadeOutMs"] as const).map((field) => (
                                <label key={field} className="inline-flex items-center gap-1">
                                    {field === "fadeInMs" ? "淡入" : "淡出"} ms
                                    <InputNumber size="small" min={0} max={selectedMediaClip.durationMs} step={100} precision={0} className="w-20"
                                        value={selectedMediaClip[field] ?? 0} onChange={(value) => updateSelectedMediaNumbers({ [field]: value ?? 0 })} />
                                </label>
                            ))}
                        </div>
                    </div>
                ) : null}

                <div className="media-editor-footer flex flex-wrap items-center gap-3" style={{ borderColor: theme.toolbar.border, background: theme.toolbar.panel }}>
                    <span className="text-xs opacity-60">
                        总时长 {formatTimelineTime(durationMs)} · {draft.clips.length} 个片段 · {draft.tracks.length} 条轨道
                    </span>
                    <div className="ml-auto flex flex-wrap items-center gap-2">
                        <Dropdown trigger={["click"]} disabled={saving || exporting} menu={{ items: [
                            ...(nativeRender ? [
                                { key: "normalize", label: "响度均衡 MP4（目标 −16 LUFS）", disabled: !hasVideoClips, onClick: () => void handleNativeExport("normalize") },
                                { key: "wasm", label: "浏览器导出 MP4", disabled: !hasVideoClips, onClick: () => void handleExport() },
                            ] : []),
                            ...(savePackage ? [{ key: "project", label: "剪辑工程包（FCPXML、原件、字幕）", disabled: !hasVideoClips, onClick: () => void handleNativeExport("project") }] : []),
                            { key: "srt", label: "导出字幕 SRT", disabled: !getOrderedSubtitleClips(draft).length, onClick: () => void handleNativeExport("subtitles") },
                        ] }}>
                            <Button size="small">更多导出</Button>
                        </Dropdown>
                        <Button size="small" type="primary" icon={<Clapperboard className="size-3.5" />} loading={exporting} disabled={!hasVideoClips} onClick={() => void (nativeRender ? handleNativeExport("mp4") : handleExport())}>
                            导出成片
                        </Button>
                        <Button size="small" icon={<Wand2 className="size-3.5" />} loading={exporting} disabled={!hasVideoClips} onClick={() => void handleCreateAssembledNode()}>
                            生成新片段
                        </Button>
                        <Button size="small" disabled={saving || finalizingExport} onClick={handleClose}>
                            取消
                        </Button>
                        <Button size="small" type="primary" loading={saving} disabled={saving || exporting || !draft.clips.length} onClick={() => void handleSave()}>
                            保存
                        </Button>
                    </div>
                </div>
            </div>
        </AppModal>
    );
}
