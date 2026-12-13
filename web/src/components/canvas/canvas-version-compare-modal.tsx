import { App, Button, Modal } from "antd";
import { Check, LocateFixed, Play, Star } from "lucide-react";
import { useRef, useState } from "react";

import { CachedResourceImage } from "@/components/cached-resource-image";
import { useResourceVideoPlayback } from "@/hooks/use-resource-video-playback";
import { canvasThemes } from "@/lib/canvas-theme";
import { canvasNodeVideoPreviewUrl } from "@/lib/canvas/canvas-media-preview";
import { useActiveTheme } from "@/stores/canvas/use-canvas-theme-store";
import { CanvasNodeType, type CanvasNodeData } from "@/types/canvas";

export function CanvasVersionCompareModal({ open, versions, onClose, onSetPrimary, onFocus }: { open: boolean; versions: CanvasNodeData[]; onClose: () => void; onSetPrimary: (nodeId: string) => void; onFocus: (nodeId: string) => void }) {
    const theme = canvasThemes[useActiveTheme()];
    const { message } = App.useApp();
    const grid = useRef<HTMLDivElement>(null);
    const alignVideos = (source: HTMLVideoElement) => {
        const videos = Array.from(grid.current?.querySelectorAll("video") ?? []);
        const others = videos.filter((item) => item !== source && item.readyState >= 1 && Number.isFinite(item.duration));
        if (!others.length) {
            message.info("请先载入另一个视频版本");
            return;
        }
        source.pause();
        const seconds = source.currentTime;
        for (const video of others) {
            video.pause();
            video.currentTime = Math.min(seconds, Math.max(0, video.duration - 0.001));
        }
        const shorter = others.some((video) => video.duration <= seconds);
        message.info(`已定位到 ${seconds.toFixed(2)} 秒${shorter ? "，较短的版本停在片尾" : ""}`);
    };
    const modalWidth = Math.min(1180, Math.max(440, 112 + versions.length * 340));
    return (
        <Modal title="版本对比" open={open} destroyOnHidden footer={null} width={modalWidth} centered onCancel={onClose} styles={{ body: { overflow: "hidden" } }}>
            <div ref={grid} className="thin-scrollbar grid max-h-[70vh] grid-flow-col auto-cols-[328px] gap-3 overflow-auto pb-2">
                {versions.map((node, index) => {
                    const media = node.metadata;
                    const hasMedia = Boolean(media?.content || media?.storageKey);
                    const isVideo = node.type === CanvasNodeType.Video;
                    const unavailable = media?.status === "loading" || media?.status === "error" || (!hasMedia && (isVideo || node.type === CanvasNodeType.Image));
                    const dimensions = media?.naturalWidth && media.naturalHeight ? `${media.naturalWidth} × ${media.naturalHeight}` : media?.size;
                    return (
                    <article key={node.id} className="overflow-hidden rounded-[var(--r-lg)] border" style={{ borderColor: node.metadata?.versionPrimary ? theme.accent.primary : theme.node.stroke, background: theme.node.panel, boxShadow: node.metadata?.versionPrimary ? "0 0 0 2px " + theme.accent.primarySoft : undefined }}>
                        <div className="flex h-11 items-center justify-between gap-3 border-b px-3" style={{ borderColor: theme.node.stroke }}>
                            <div className="flex min-w-0 flex-1 items-center gap-2"><span className="grid size-7 shrink-0 place-items-center rounded-[var(--r-full)] border text-[var(--node-badge-fs)] font-semibold leading-none" style={{ background: node.metadata?.versionPrimary ? theme.accent.primarySoft : theme.toolbar.itemHover, borderColor: node.metadata?.versionPrimary ? theme.accent.primary : theme.node.stroke, color: node.metadata?.versionPrimary ? theme.accent.primary : theme.node.text }}>{node.metadata?.versionLabel || "-"}</span><span className="min-w-0 truncate text-xs font-semibold" title={node.title}>{node.title}</span></div>
                            {node.metadata?.versionPrimary ? <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[var(--fs-tiny)] font-medium" style={{ color: theme.accent.primary }}><Check className="size-3" />主版本</span> : null}
                        </div>
                        {open && isVideo && hasMedia ? (
                            <VersionVideo key={media?.storageKey || media?.content} node={node} eager={index < 2} onAlign={alignVideos} />
                        ) : (
                            <button type="button" className="block h-52 w-full overflow-hidden" style={{ background: theme.node.fill }} onClick={() => onFocus(node.id)}>
                                {node.type === CanvasNodeType.Image && hasMedia ? (
                                    <CachedResourceImage storageKey={media?.storageKey} src={media?.content} alt={node.title || "版本图片"} className="size-full object-contain" fallback="图片无法读取" loadingFallback="正在读取图片…" />
                                ) : (
                                    <span className="grid size-full place-items-center px-4 text-center text-xs" style={{ color: theme.node.muted }}>
                                        {media?.status === "loading" ? "正在生成…" : media?.status === "error" ? "生成失败，点击查看节点" : "点击定位到画布节点"}
                                    </span>
                                )}
                            </button>
                        )}
                        <div className="space-y-2 p-3 text-[var(--fs-label)]">
                            <Info label="模型" value={node.metadata?.model || "默认模型"} />
                            <Info label="尺寸" value={dimensions || "未记录"} />
                            <div><div className="whitespace-nowrap opacity-45">提示词</div><div className="mt-1 line-clamp-5 whitespace-pre-wrap break-words leading-5">{node.metadata?.composerContent || node.metadata?.prompt || "未填写"}</div></div>
                            <div className="flex gap-2">
                                <Button size="small" className="flex-1" type={media?.versionPrimary ? "default" : "primary"} disabled={media?.versionPrimary || unavailable} icon={<Star className="size-3.5" />} onClick={() => onSetPrimary(node.id)}>{media?.versionPrimary ? "当前主版本" : "设为主版本"}</Button>
                                <Button size="small" icon={<LocateFixed className="size-3.5" />} onClick={() => onFocus(node.id)}>定位到画布</Button>
                            </div>
                        </div>
                    </article>
                    );
                })}
            </div>
        </Modal>
    );
}

function VersionVideo({ node, eager, onAlign }: { node: CanvasNodeData; eager: boolean; onAlign: (video: HTMLVideoElement) => void }) {
    const [active, setActive] = useState(eager);
    const [duration, setDuration] = useState(0);
    const video = useRef<HTMLVideoElement>(null);
    const playback = useResourceVideoPlayback(node.metadata?.storageKey || "", node.metadata?.content || "", active);
    const poster = canvasNodeVideoPreviewUrl(node);
    if (!active) {
        return (
            <button type="button" className="relative grid h-52 w-full place-items-center" onClick={() => setActive(true)}>
                {poster && <img className="absolute size-full object-contain" alt="" src={poster} loading="lazy" />}
                <span className="relative flex items-center gap-2 rounded-full bg-black/70 px-3 py-1 text-xs text-white"><Play className="size-3" />载入视频</span>
            </button>
        );
    }
    if (playback.error || !playback.url) {
        return (
            <div className="grid h-52 place-items-center text-xs">
                {playback.error ? <Button title={playback.error} onClick={playback.retry}>重新读取视频</Button> : "正在读取视频…"}
            </div>
        );
    }
    return (
        <div className="h-52">
            <video
                ref={video} aria-label={node.title || "版本视频"} src={playback.url} poster={poster || undefined}
                controls playsInline preload="metadata" className="h-44 w-full bg-black object-contain"
                onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
                onError={() => { if (!playback.requestCompatible()) playback.fail(); }}
            />
            <div className="flex h-8 items-center justify-between px-3 text-xs">
                <span>{Number.isFinite(duration) && duration > 0 ? `${duration.toFixed(2)} 秒` : "读取时长中…"}</span>
                <Button size="small" type="link" disabled={!duration} onClick={() => video.current && onAlign(video.current)}>其他版本对齐到此处</Button>
            </div>
        </div>
    );
}

function Info({ label, value }: { label: string; value: string }) {
    return <div className="flex min-w-0 items-center gap-3"><span className="w-9 shrink-0 whitespace-nowrap opacity-45">{label}</span><span className="min-w-0 flex-1 truncate text-right font-medium" title={value}>{value}</span></div>;
}
