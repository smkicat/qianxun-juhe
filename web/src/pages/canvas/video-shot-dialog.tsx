import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, Input, InputNumber, Modal, Select, Spin } from "antd";
import { Trash2 } from "lucide-react";
import { formatVideoFrameTime } from "@/lib/canvas/canvas-video-frame";
import { assertUserScope, type CapturedUserScope } from "@/lib/user-scope-guard";
import { desktopMediaPath } from "@/services/api/resources";
import { analyzeVideoShots, extractVideoShots, type ShotAnalysis, type VideoShot } from "@/services/api/video-shots";

type Props = {
    resourceId: string;
    scope: CapturedUserScope;
    onClose: () => void;
    onInsert: (shots: VideoShot[], signal: AbortSignal) => Promise<void>;
};

const thresholds = [
    { value: 15, label: "灵敏 · 更多切点" },
    { value: 30, label: "标准" },
    { value: 55, label: "保守 · 更少切点" },
    { value: 100, label: "手动标记" },
];

export function VideoShotDialog({ resourceId, scope, onClose, onInsert }: Props) {
    const video = useRef<HTMLVideoElement>(null);
    const active = useRef<AbortController | null>(null);
    const [analysis, setAnalysis] = useState<ShotAnalysis>();
    const [threshold, setThreshold] = useState(30);
    const [label, setLabel] = useState("");
    const [position, setPosition] = useState(0);
    const [previewFailed, setPreviewFailed] = useState(false);
    const [phase, setPhase] = useState("");
    const [error, setError] = useState("");
    const busy = Boolean(phase);
    const cuts = analysis?.cutsMs ?? [];
    const duration = analysis?.durationMs ?? 0;

    const run = useCallback(async (status: string, work: (signal: AbortSignal) => Promise<void>) => {
        if (active.current) return;
        const request = new AbortController();
        active.current = request;
        setPhase(status);
        setError("");
        try {
            assertUserScope(scope);
            await work(request.signal);
        } catch (reason) {
            if (!request.signal.aborted) setError(reason instanceof Error ? reason.message : "处理失败，请重试");
        } finally {
            if (active.current === request) {
                active.current = null;
                setPhase("");
            }
        }
    }, [scope]);

    const detect = useCallback((value: number) => run("正在本机检测切点…", async (signal) => {
        const next = await analyzeVideoShots(resourceId, value, signal, scope);
        signal.throwIfAborted();
        assertUserScope(scope);
        setAnalysis(next);
    }), [resourceId, run, scope]);

    useEffect(() => {
        const timer = window.setTimeout(() => void detect(30), 0);
        return () => {
            window.clearTimeout(timer);
            active.current?.abort();
            active.current = null;
        };
    }, [detect]);

    const seek = (ms: number) => {
        if (video.current && !previewFailed) {
            video.current.pause();
            video.current.currentTime = ms / 1000;
        }
        setPosition(ms);
    };
    const changeCuts = (cutsMs: number[]) => {
        if (!analysis) return;
        setAnalysis({ ...analysis, cutsMs });
        setError("");
    };
    const canAdd = cuts.length < 63 && position >= 250 && position <= duration - 250 && cuts.every((cut) => Math.abs(cut - position) >= 250);
    const generate = () => {
        if (!analysis) return;
        video.current?.pause();
        void run(`正在本机生成 ${cuts.length + 1} 段视频和代表帧…`, async (signal) => {
            const shots = await extractVideoShots(resourceId, analysis, label.trim(), signal, scope);
            signal.throwIfAborted();
            setPhase("正在保存素材并创建分镜表…");
            await onInsert(shots, signal);
        });
    };
    const close = () => {
        active.current?.abort();
        onClose();
    };
    return (
        <Modal open title="自动拆镜" width={820} centered onCancel={close} mask={{ closable: !busy }}
            footer={<div className="flex flex-wrap items-center justify-end gap-2">
                {busy && <span role="status" className="mr-auto flex items-center gap-2 text-sm"><Spin size="small" />{phase}</span>}
                <Button onClick={close}>{busy ? "取消处理" : "取消"}</Button>
                <Button type="primary" disabled={!analysis || busy} onClick={generate}>
                    {analysis ? `生成 ${cuts.length + 1} 个镜头和分镜表` : "生成分镜表"}
                </Button>
            </div>}>
            <div className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto py-2">
                <div className="flex flex-wrap items-center gap-2">
                    <Select aria-label="检测灵敏度" style={{ width: 170 }} value={threshold} options={thresholds} onChange={setThreshold} disabled={busy} />
                    <Button disabled={busy} onClick={() => void detect(threshold)}>重新检测</Button>
                    <span className="text-xs opacity-70">重新检测会替换切点。每段至少 0.25 秒，最多 64 段。</span>
                </div>
                {error && <Alert type="error" showIcon title={error} />}
                <div className="grid gap-4 md:grid-cols-[1.5fr_1fr]">
                    <div className="flex min-w-0 flex-col gap-3">
                        <video ref={video} className="aspect-video max-h-[36vh] w-full rounded-lg bg-black" src={desktopMediaPath(resourceId) + "?variant=playback"}
                            controls preload="metadata" onTimeUpdate={(event) => setPosition(Math.round(event.currentTarget.currentTime * 1000))}
                            onError={() => setPreviewFailed(true)} />
                        {previewFailed && <span className="text-xs">当前格式无法预览，可输入秒数添加切点。</span>}
                        <div className="flex flex-wrap items-center gap-2">
                            <InputNumber aria-label="当前位置（秒）" min={0} max={duration / 1000} value={position / 1000} precision={3} step={0.04}
                                disabled={!analysis || busy} onChange={(v) => v !== null && seek(Math.round(v * 1000))} />
                            <span className="text-xs tabular-nums">秒 / {formatVideoFrameTime(duration)}</span>
                            <Button disabled={!canAdd || busy} onClick={() => changeCuts([...cuts, position].sort((a, b) => a - b))}>添加切点</Button>
                        </div>
                    </div>
                    <div className="min-w-0">
                        <div className="mb-2 text-sm font-medium">切点（秒） · {cuts.length}</div>
                        <div className="flex max-h-[34vh] flex-col gap-2 overflow-y-auto pr-1">
                            {analysis && !cuts.length && <p className="py-5 text-sm opacity-70">当前保留整段视频，可在左侧添加切点。</p>}
                            {cuts.map((cut, i) => (
                                <div key={i} className="flex items-center gap-2">
                                    <Button type="text" className="tabular-nums" onClick={() => seek(cut)}>{formatVideoFrameTime(cut)}</Button>
                                    <InputNumber aria-label={`切点 ${i + 1}（秒）`} precision={3} step={0.04} disabled={busy}
                                        min={((cuts[i - 1] ?? 0) + 250) / 1000} max={((cuts[i + 1] ?? duration) - 250) / 1000}
                                        value={cut / 1000} onChange={(value) => {
                                            if (value === null) return;
                                            const ms = Math.round(value * 1000);
                                            if (ms < (cuts[i - 1] ?? 0) + 250 || ms > (cuts[i + 1] ?? duration) - 250) return;
                                            changeCuts(cuts.map((old, j) => i === j ? ms : old));
                                            seek(ms);
                                        }} />
                                    <Button type="text" disabled={busy} aria-label={`删除切点 ${i + 1}`} icon={<Trash2 size={15} />}
                                        onClick={() => changeCuts(cuts.filter((_, j) => i !== j))} />
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
                <label className="flex flex-wrap items-center gap-3 text-sm">
                    右上角文字
                    <Input className="max-w-64" placeholder="可选，如 AI 生成" maxLength={28} allowClear disabled={busy} value={label} onChange={(event) => setLabel(event.target.value)} />
                    <span className="text-xs opacity-70">仅写入新视频和代表帧，原片不变。</span>
                </label>
            </div>
        </Modal>
    );
}
