import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ArrowUp, LoaderCircle, X } from "lucide-react";

import { moveVideoCrop, resizeVideoCrop, videoAreaLabels, type VideoAreaSelection, type VideoCropHandle, type VideoCropRect } from "@/lib/canvas/video-crop-geometry";
import { subscribeCanvasViewportPreview } from "@/lib/canvas/canvas-live-viewport";

const cropHandles: VideoCropHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

type CanvasVideoCropEditorProps = {
    allowRegions?: boolean;
    videoUrl: string;
    videoDimensions: { width: number; height: number };
    onCancel: () => void;
    onConfirm: (selection: VideoAreaSelection, sourceDimensions: { width: number; height: number }) => void | Promise<void>;
};

export function CanvasVideoCropEditor({ videoUrl, videoDimensions, allowRegions = false, onCancel, onConfirm }: CanvasVideoCropEditorProps) {
    const frameRef = useRef<HTMLDivElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const [operation, setOperation] = useState<VideoAreaSelection["operation"]>("crop");
    const [duration, setDuration] = useState(0);
    const [previewError, setPreviewError] = useState(false);
    const [saved, setSaved] = useState<VideoCropRect[]>([]);
    const editingRegions = operation !== "crop";
    const label = videoAreaLabels[operation];
    const [sourceDimensions, setSourceDimensions] = useState(videoDimensions);
    const [crop, setCrop] = useState<VideoCropRect>(() => initialVideoCrop(videoDimensions));
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (videoRef.current?.videoWidth) return;
        setSourceDimensions(videoDimensions);
        setCrop(initialVideoCrop(videoDimensions));
    }, [videoDimensions.height, videoDimensions.width, videoUrl]);
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onCancel(); };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [onCancel]);

    const beginDrag = (event: ReactPointerEvent, handle?: VideoCropHandle) => {
        const frame = frameRef.current?.getBoundingClientRect();
        if (!frame?.width || !frame.height) return;
        event.preventDefault();
        event.stopPropagation();
        const startPointer = { x: event.clientX, y: event.clientY };
        const startCrop = crop;
        const scale = { x: sourceDimensions.width / frame.width, y: sourceDimensions.height / frame.height };
        const onMove = (moveEvent: PointerEvent) => {
            const deltaX = (moveEvent.clientX - startPointer.x) * scale.x;
            const deltaY = (moveEvent.clientY - startPointer.y) * scale.y;
            setCrop(handle
                ? resizeVideoCrop(startCrop, sourceDimensions, handle, deltaX, deltaY)
                : moveVideoCrop(startCrop, sourceDimensions, deltaX, deltaY));
        };
        const onUp = () => {
            document.removeEventListener("pointermove", onMove);
            document.removeEventListener("pointerup", onUp);
            document.removeEventListener("pointercancel", onUp);
        };
        document.addEventListener("pointermove", onMove);
        document.addEventListener("pointerup", onUp);
        document.addEventListener("pointercancel", onUp);
    };

    const left = crop.x / sourceDimensions.width * 100;
    const top = crop.y / sourceDimensions.height * 100;
    const width = crop.width / sourceDimensions.width * 100;
    const height = crop.height / sourceDimensions.height * 100;
    const sizeLabel = `${crop.width} × ${crop.height}`;
    const regions = [...saved, crop];
    const { width: sourceWidth, height: sourceHeight } = sourceDimensions;
    let warning = "";
    if (editingRegions) {
        if (previewError) warning = "无法读取视频，请检查原片";
        else if (!duration) warning = "正在读取原片尺寸…";
        else if (sourceWidth % 2 || sourceHeight % 2 || sourceWidth < 16 || sourceHeight < 16) warning = "需要宽高为偶数且至少 16 像素的原片";
        else if (operation === "repair" && regions.some(r => r.x < 2 || r.y < 2 || r.x + r.width > sourceWidth - 2 || r.y + r.height > sourceHeight - 2)) {
            warning = "修补选区距画面边缘至少留 2 像素";
        }
    }
    const confirmLabel = (isSubmitting ? "正在" : "确认") + label;
    const regionStyle = operation === "cover" ? "bg-black" : operation === "mosaic" ? "bg-black/25 backdrop-blur-md" : "bg-sky-400/20";
    const screenScale = "scale(var(--canvas-live-inverse-scale, 1))";
    const confirmCrop = async () => {
        if (isSubmitting || warning) return;
        setIsSubmitting(true);
        try {
            await onConfirm(operation === "crop" ? { operation, crop } : { operation, regions }, sourceDimensions);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div
            ref={frameRef}
            data-video-crop-inline="true"
            aria-label={`视频${label}选区`}
            className="absolute inset-0 z-[calc(var(--node-z-overlay)+2)] overflow-visible rounded-[inherit] select-none"
            onMouseDown={(event) => event.stopPropagation()}
            onPointerDown={(event) => event.stopPropagation()}
        >
            <video
                ref={videoRef}
                data-video-crop-metadata-loader="true"
                src={videoUrl}
                preload={editingRegions ? "auto" : "metadata"}
                muted
                playsInline
                className={editingRegions ? "absolute inset-0 size-full rounded-[inherit] bg-black object-fill" : "hidden"}
                onError={() => setPreviewError(true)}
                onLoadedMetadata={(event) => {
                    const { videoWidth, videoHeight, duration } = event.currentTarget;
                    if (!videoWidth || !videoHeight) return;
                    const dimensions = { width: videoWidth, height: videoHeight };
                    setPreviewError(!Number.isFinite(duration) || duration <= 0);
                    setDuration(Number.isFinite(duration) ? duration : 0);
                    setSourceDimensions(dimensions);
                    setSaved([]);
                    setCrop(editingRegions ? initialRegion(dimensions, 0) : initialVideoCrop(dimensions));
                }}
            />
            <div className="absolute inset-0 overflow-hidden rounded-[inherit]">
                {editingRegions ? saved.map((region, i) => (
                    <button key={i} type="button" aria-label={`编辑选区 ${i + 1}`} className={`absolute border border-dashed border-white/80 ${regionStyle}`}
                        style={{ left: `${region.x / sourceWidth * 100}%`, top: `${region.y / sourceHeight * 100}%`, width: `${region.width / sourceWidth * 100}%`, height: `${region.height / sourceHeight * 100}%` }}
                        onClick={() => {
                            setSaved(saved.map((item, index) => index === i ? crop : item));
                            setCrop(region);
                        }} />
                )) : <div className="pointer-events-none absolute inset-0 bg-black/25" />}
                <div
                    className={`absolute cursor-move border border-white ${editingRegions ? regionStyle : "shadow-[0_0_0_9999px_rgba(0,0,0,.58)]"}`}
                    style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}
                    onPointerDown={(event) => beginDrag(event)}
                >
                    {!editingRegions && <span data-canvas-no-zoom className="pointer-events-none absolute left-1.5 top-1.5 rounded-md bg-black/72 px-1.5 py-0.5 text-xs font-medium tabular-nums text-white shadow-sm" style={{ transform: screenScale, transformOrigin: "left top" }}>{sizeLabel}</span>}
                    {!editingRegions && <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-50" aria-hidden>
                        <i className="border-b border-r border-white/60" /><i className="border-b border-r border-white/60" /><i className="border-b border-white/60" />
                        <i className="border-b border-r border-white/60" /><i className="border-b border-r border-white/60" /><i className="border-b border-white/60" />
                        <i className="border-r border-white/60" /><i className="border-r border-white/60" /><i />
                    </div>}
                    {cropHandles.map((handle) => (
                        <button key={handle} type="button" aria-label={`resize-${handle}`} data-canvas-no-zoom className="absolute z-10 grid size-5 place-items-center rounded-full" style={{ ...handlePosition(handle), transform: `translate(-50%, -50%) ${screenScale}`, transformOrigin: "center" }} onPointerDown={(event) => beginDrag(event, handle)}>
                            <span className="pointer-events-none size-3 rounded-full border-2 border-white bg-neutral-900 shadow-sm" />
                        </button>
                    ))}
                </div>
            </div>

            <VideoAreaToolbar frameRef={frameRef} floating={allowRegions}>
                {allowRegions && <div className="flex gap-1" role="group" aria-label="画面处理方式">
                    {(["crop", "cover", "mosaic", "repair"] as const).map(mode => (
                        <button key={mode} type="button" aria-pressed={mode === operation}
                            className="flex-1 rounded-lg px-2 py-1.5 whitespace-nowrap hover:bg-white/10 aria-pressed:bg-white/20"
                            onClick={() => {
                                if (mode === operation) return;
                                if (mode === "crop" || !editingRegions) {
                                    setSaved([]);
                                    setCrop(mode === "crop" ? initialVideoCrop(sourceDimensions) : initialRegion(sourceDimensions, 0));
                                }
                                setOperation(mode);
                            }}>{videoAreaLabels[mode]}</button>
                    ))}
                </div>}
                {editingRegions && <>
                    <div className="flex items-center gap-2 px-2">
                        <span>查看原片</span>
                        <input aria-label="查看原片时间点" type="range" min={0} max={Math.max(0, duration - 0.001)} step={0.001} defaultValue={0}
                            className="w-0 flex-1 accent-white" onChange={event => { if (videoRef.current && duration) videoRef.current.currentTime = event.currentTarget.valueAsNumber; }} />
                        <span>全片固定 · {regions.length}/8</span>
                    </div>
                    <p role="status" className={`px-2 text-center ${warning ? "text-amber-300" : "text-white/70"}`}>
                        {warning || (operation === "cover" ? "不跟踪移动目标，导出前请逐段核对" : operation === "mosaic" ? "预览仅示意，敏感内容请选实心遮挡" : "用周边像素修补，适合固定小区域")}
                    </p>
                </>}
                <div className="flex items-center justify-between gap-1">
                    <button type="button" aria-label={`取消${label}`} title={`取消${label}`} onClick={onCancel} className="grid size-8 place-items-center rounded-xl text-white/72 transition hover:bg-white/10 hover:text-white"><X className="size-4" /></button>
                    <span className="border-l border-white/12 pl-3 pr-1 text-xs font-medium tabular-nums text-white/88">{sizeLabel}</span>
                    {editingRegions && <>
                        <button type="button" disabled={regions.length >= 8 || !duration} className="rounded-lg p-1.5 hover:bg-white/10 disabled:opacity-40"
                            onClick={() => { setSaved(regions); setCrop(initialRegion(sourceDimensions, regions.length)); }}>添加选区</button>
                        <button type="button" disabled={!saved.length} className="rounded-lg p-1.5 hover:bg-white/10 disabled:opacity-40"
                            onClick={() => { setCrop(saved[saved.length - 1]); setSaved(saved.slice(0, -1)); }}>移除</button>
                    </>}
                    <button type="button" aria-label={confirmLabel} title={confirmLabel} disabled={isSubmitting || Boolean(warning)} onClick={() => void confirmCrop()} className="grid size-8 place-items-center rounded-xl bg-white text-black transition hover:bg-white/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50">{isSubmitting ? <LoaderCircle className="size-4 animate-spin" stroke="#111111" strokeWidth={2.25} /> : <ArrowUp className="size-4" stroke="#111111" strokeWidth={2.25} />}</button>
                </div>
            </VideoAreaToolbar>
        </div>
    );
}

function VideoAreaToolbar({ frameRef, floating, children }: { frameRef: RefObject<HTMLDivElement | null>; floating: boolean; children: ReactNode }) {
    const panelRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const frame = frameRef.current;
        const panel = panelRef.current;
        if (!panel || !frame) return;
        const viewport = frame.closest<HTMLDivElement>("[data-canvas-viewport]");
        const position = () => {
            const box = frame.getBoundingClientRect();
            const { width, height } = panel.getBoundingClientRect();
            const canvas = viewport?.getBoundingClientRect();
            const gap = 12;
            const minX = Math.max(0, canvas?.left ?? 0) + gap;
            const minY = Math.max(0, canvas?.top ?? 0) + gap;
            const maxX = Math.min(innerWidth, canvas?.right ?? innerWidth) - width - gap;
            const maxY = Math.min(innerHeight, canvas?.bottom ?? innerHeight) - height - gap;
            let x = box.left + (box.width - width) / 2;
            let y = box.bottom + gap;
            if (y > maxY) {
                y = box.top - height - gap;
                if (y < minY) {
                    // A zoomed node may have no room above or below it.
                    x = box.right + gap <= maxX ? box.right + gap : box.left - width - gap;
                    y = box.top + (box.height - height) / 2;
                }
            }
            panel.style.left = Math.round(Math.max(gap, Math.min(maxX, Math.max(minX, x)))) + "px";
            panel.style.top = Math.round(Math.max(gap, Math.min(maxY, Math.max(minY, y)))) + "px";
        };
        position();
        const observer = new ResizeObserver(position);
        observer.observe(panel);
        observer.observe(frame);
        if (viewport) observer.observe(viewport);
        const unsubscribe = viewport && subscribeCanvasViewportPreview(viewport, position);
        const world = frame.closest("[data-canvas-world-layer]");
        const transformObserver = new MutationObserver(position);
        if (world) transformObserver.observe(world, { attributes: true, attributeFilter: ["style"] });
        window.addEventListener("resize", position);
        return () => {
            unsubscribe?.();
            window.removeEventListener("resize", position);
            observer.disconnect();
            transformObserver.disconnect();
        };
    }, [frameRef, floating]);

    const classes = "w-max space-y-1.5 rounded-2xl border border-white/12 bg-[#202020]/95 p-1.5 text-xs text-white shadow-xl backdrop-blur-xl";
    if (!floating || typeof document === "undefined") {
        return <div data-canvas-no-zoom className={`absolute left-1/2 ${classes}`}
            style={{ top: "calc(100% + 12px * var(--canvas-live-inverse-scale, 1))", transform: "translateX(-50%) scale(var(--canvas-live-inverse-scale, 1))", transformOrigin: "center top" }}>
            {children}
        </div>;
    }
    return createPortal(
        <div ref={panelRef} data-video-area-controls data-canvas-no-zoom
            className={`fixed z-[var(--z-canvas-overlay-active)] max-w-[calc(100vw-24px)] ${classes}`}
            onClick={event => event.stopPropagation()}>
            {children}
        </div>,
        document.body,
    );
}

function initialRegion(video: { width: number; height: number }, index: number): VideoCropRect {
    const width = Math.max(16, Math.round(video.width * 0.3));
    const height = Math.max(16, Math.round(video.height * 0.16));
    const x = Math.round((video.width - width) * (index % 2 ? 0.85 : 0.15));
    const y = Math.round((video.height - height) * (0.85 - Math.floor(index / 2) * 0.23));
    return { x, y, width, height };
}

function initialVideoCrop(video: { width: number; height: number }): VideoCropRect {
    const x = Math.round(video.width * 0.1);
    const y = Math.round(video.height * 0.1);
    return { x, y, width: Math.max(16, video.width - x * 2), height: Math.max(16, video.height - y * 2) };
}

function handlePosition(handle: VideoCropHandle) {
    return { left: handle.includes("w") ? "0%" : handle.includes("e") ? "100%" : "50%", top: handle.includes("n") ? "0%" : handle.includes("s") ? "100%" : "50%" };
}
