import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Pause, Play } from "lucide-react";

import { canvasThemes } from "@/lib/canvas-theme";
import { resolveMediaUrl } from "@/services/file-storage";
import { desktopMediaPath } from "@/services/api/resources";
import { nativeVideoResourceId } from "@/services/api/video-edits";
import { useResourceVideoPlayback } from "@/hooks/use-resource-video-playback";
import { formatTimelineTime } from "@/lib/timeline/timeline-view";
import { createDefaultSubtitleStyle } from "@/types/timeline";
import type { TimelineClip } from "@/types/timeline";
import type { CanvasNodeData } from "@/types/canvas";
import { CanvasSubtitleOverlay } from "./canvas-subtitle-overlay";

type CanvasTheme = (typeof canvasThemes)[keyof typeof canvasThemes];

type CanvasTimelinePreviewProps = {
    clips: TimelineClip[];
    nodes: CanvasNodeData[];
    playheadMs: number;
    playing: boolean;
    theme: CanvasTheme;
    onTogglePlay: () => void;
    onPlayheadChange: (ms: number) => void;
};

const PREVIEW_WIDTH = 300;
const PREVIEW_HEIGHT = 168;
// The browser only plays media streams. Native exports apply the same clip
// offsets, mute state and envelope in FFmpeg, without a client-side mixdown.
function useClipPlayback(ref: RefObject<HTMLMediaElement | null>, url: string, clip: TimelineClip | null, playheadMs: number, playing: boolean) {
    useEffect(() => {
        const player = ref.current;
        if (!player || !url || !clip) return;
        const offset = Math.max(0, playheadMs - clip.startMs);
        const target = ((clip.sourceStartMs ?? 0) + offset) / 1000;
        const fadeIn = clip.fadeInMs ? Math.min(1, offset / clip.fadeInMs) : 1;
        const fadeOut = clip.fadeOutMs ? Math.min(1, (clip.durationMs - offset) / clip.fadeOutMs) : 1;
        player.volume = Math.max(0, Math.min(1, (clip.volume ?? 1) * fadeIn * fadeOut));
        const seek = () => {
            if (Math.abs(player.currentTime - target) > (playing ? 0.15 : 0.01)) player.currentTime = target;
        };
        if (player.readyState >= 1) seek();
        else player.addEventListener("loadedmetadata", seek, { once: true });
        if (playing && player.paused && !player.ended) void player.play().catch(() => undefined);
        if (!playing && !player.paused) player.pause();
        return () => player.removeEventListener("loadedmetadata", seek);
    }, [ref, url, clip, playheadMs, playing]);
}

function AudioPreview({ clip, node, playheadMs, playing }: { clip: TimelineClip; node?: CanvasNodeData; playheadMs: number; playing: boolean }) {
    const ref = useRef<HTMLAudioElement>(null);
    const media = clip.directMedia ?? node?.metadata;
    const key = media?.storageKey || "";
    const fallback = clip.directMedia?.url || media?.content || clip.directMedia?.dataUrl || "";
    const id = nativeVideoResourceId({ storageKey: key, content: fallback });
    const [resolved, setResolved] = useState("");
    useEffect(() => {
        if (id) return;
        let live = true;
        setResolved("");
        void resolveMediaUrl(key, fallback).then((url) => { if (live) setResolved(url); }).catch(() => undefined);
        return () => { live = false; };
    }, [id, key, fallback]);
    const url = id ? desktopMediaPath(id) : resolved;
    useClipPlayback(ref, url, clip, playheadMs, playing);
    return url ? <audio ref={ref} preload="metadata" src={url} /> : null;
}

/** A shared playhead keeps gaps, audio-only sections and adjacent cuts in order. */
export function CanvasTimelinePreview({ clips, nodes, playheadMs, playing, theme, onTogglePlay, onPlayheadChange }: CanvasTimelinePreviewProps) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [videoSize, setVideoSize] = useState<{ width: number; height: number } | null>(null);
    const endMs = useMemo(() => clips.reduce((end, clip) => Math.max(end, clip.startMs + clip.durationMs), 0), [clips]);
    const active = useMemo(() => clips.filter((clip) => playheadMs >= clip.startMs && playheadMs < clip.startMs + clip.durationMs), [clips, playheadMs]);
    const activeVideoClip = active.find((clip) => clip.kind === "video") ?? null;
    const audioClips = active.filter((clip) => clip.kind === "audio" && clip.volume !== 0);
    const activeSubtitleClip = active.find((clip) => clip.kind === "subtitle" && clip.text?.trim());
    const byId = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
    const activeNode = activeVideoClip ? byId.get(activeVideoClip.nodeId) : undefined;
    const media = activeVideoClip?.directMedia ?? activeNode?.metadata;
    const playback = useResourceVideoPlayback(media?.storageKey || "", activeVideoClip?.directMedia?.url || media?.content || activeVideoClip?.directMedia?.dataUrl || "", Boolean(activeVideoClip));
    const videoUrl = playback.url;
    useClipPlayback(videoRef, videoUrl, activeVideoClip, playheadMs, playing);
    const subtitleStyle = activeNode?.metadata?.subtitleStyle || createDefaultSubtitleStyle();
    const activeHighlight = useMemo(() => {
        if (!activeSubtitleClip || activeSubtitleClip.subtitleEntryIndex === undefined || activeSubtitleClip.subtitleEntryIndex < 0 || !activeNode) return undefined;
        // subtitleEntryIndex 与字幕条目 index 同为 1 基，直接匹配，不再 +1（此前高亮永远匹配不上）。
        return (activeNode.metadata?.subtitleHighlights || []).find((item) => item.entryIndex === activeSubtitleClip.subtitleEntryIndex);
    }, [activeNode, activeSubtitleClip]);

    const time = useRef(playheadMs);
    useEffect(() => { time.current = playheadMs; }, [playheadMs]);
    const buffering = Boolean(activeVideoClip && playback.loading);
    useEffect(() => {
        if (!playing || buffering) return;
        const start = performance.now() - time.current;
        const timer = window.setInterval(() => {
            const next = Math.round(performance.now() - start);
            onPlayheadChange(Math.min(next, endMs));
            if (next >= endMs) {
                window.clearInterval(timer);
                onTogglePlay();
            }
        }, 80);
        return () => window.clearInterval(timer);
    }, [playing, buffering, endMs, onPlayheadChange, onTogglePlay]);

    const previewDisplay = useMemo(() => {
        if (!videoSize || videoSize.height <= 0) return null;
        const ratio = videoSize.width / videoSize.height;
        let width = PREVIEW_WIDTH;
        let height = width / ratio;
        if (height > PREVIEW_HEIGHT) {
            height = PREVIEW_HEIGHT;
            width = Math.round(height * ratio);
        }
        return { width: Math.round(width), height: Math.round(height) };
    }, [videoSize]);

    return (
        <div className="canvas-timeline-preview flex items-center gap-3 border-b px-4 py-2.5" style={{ borderColor: theme.toolbar.border, background: theme.toolbar.panel }}>
            <div className="relative grid shrink-0 place-items-center overflow-hidden rounded-lg bg-black" style={{ width: PREVIEW_WIDTH, height: PREVIEW_HEIGHT }} data-canvas-no-zoom>
                {audioClips.map((clip) => <AudioPreview key={clip.id} clip={clip} node={byId.get(clip.nodeId)} playheadMs={playheadMs} playing={playing} />)}
                {videoUrl && activeVideoClip ? (
                    <div className="relative" style={previewDisplay ? { width: previewDisplay.width, height: previewDisplay.height } : { width: "100%", height: "100%" }}>
                        <video ref={videoRef} className="block h-full w-full" src={videoUrl} playsInline preload="metadata"
                            onError={() => { if (!playback.requestCompatible() && playing) onTogglePlay(); }}
                            onLoadedMetadata={({ currentTarget }) => setVideoSize({ width: currentTarget.videoWidth, height: currentTarget.videoHeight })} />
                        {activeSubtitleClip && <CanvasSubtitleOverlay text={activeSubtitleClip.text || ""} highlight={activeHighlight} style={subtitleStyle} />}
                    </div>
                ) : (
                    <div className="mb-20 px-4 text-center text-xs text-white/70">{buffering ? "准备预览…" : playback.error ? "视频暂时无法读取" : audioClips.length ? "音频预览" : "此处无视频"}</div>
                )}
                {endMs > 0 && <button type="button" className="absolute inset-0 z-10 grid place-items-center"
                    aria-label={playing ? "暂停预览" : "播放预览"} onClick={(event) => {
                        event.stopPropagation();
                        if (!playing && playheadMs >= endMs) onPlayheadChange(0);
                        if (playback.error) playback.retry();
                        onTogglePlay();
                    }}>
                    <span className="grid size-10 place-items-center rounded-full bg-black/45 text-white backdrop-blur transition hover:scale-105 hover:bg-black/60">
                        {playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />}
                    </span>
                </button>}
            </div>
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs">
                    <span className="truncate font-semibold" style={{ color: theme.accent.primary }}>
                        {activeVideoClip?.title || "无视频片段"}
                    </span>
                    <span className="opacity-45 tabular-nums">{activeVideoClip ? `${formatTimelineTime(activeVideoClip.startMs)} ~ ${formatTimelineTime(activeVideoClip.startMs + activeVideoClip.durationMs)}` : ""}</span>
                </div>
                <div className="mt-1.5 max-h-16 min-h-10 overflow-y-auto rounded-lg border px-2.5 py-1.5 text-xs leading-5" style={{ borderColor: theme.toolbar.border, background: theme.node.fill }}>
                    {activeSubtitleClip ? activeSubtitleClip.text : <span className="opacity-40">此处无字幕，点选字幕片段后在下方编辑</span>}
                </div>
            </div>
        </div>
    );
}
