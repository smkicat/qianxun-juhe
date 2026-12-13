import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { runTimelineDialogSaveAttempt } from "@/components/canvas/canvas-timeline-dialog";
import { createDefaultTracks, normalizeTimelineProject } from "@/lib/timeline/timeline-tracks";
import { syncNodeSubtitlesToTimeline, syncTimelineSubtitleClips } from "@/lib/timeline/timeline-build";
import { CanvasNodeType, type CanvasNodeData } from "@/types/canvas";
import { useCanvasStore, withCanvasStorePersistenceSuppressed } from "@/stores/canvas/use-canvas-store";
import type { TimelineProject } from "@/types/timeline";

function sampleTimeline(): TimelineProject {
    return normalizeTimelineProject({
        version: 2,
        tracks: createDefaultTracks(),
        durationMs: 5600,
        clips: [
            {
                id: "clip-audio-1",
                kind: "audio",
                nodeId: "7vvfM674HnenwTekmj88V",
                trackId: "audio-1",
                startMs: 0,
                durationMs: 5600,
                title: "旁白",
                sourceStartMs: 0,
                sourceDurationMs: 5600,
            },
        ],
    });
}

function reloadedTimeline(project: unknown): TimelineProject {
    const payload = JSON.parse(JSON.stringify(project)) as { timeline?: TimelineProject };
    expect(payload.timeline).toBeDefined();
    return payload.timeline!;
}

describe("canvas timeline persistence", () => {
    test("字幕按各段的原片入点裁切，重开保留人工编辑和删除", () => {
        const entries = [{ index: 1, text: "过渡", startMs: 1500, endMs: 2500 }, { index: 2, text: "已剪掉", startMs: 3100, endMs: 3700 }];
        const video: CanvasNodeData = { id: "v", type: CanvasNodeType.Video, title: "原片", position: { x: 0, y: 0 }, width: 320, height: 180, metadata: { subtitleEntries: entries } };
        const cut = normalizeTimelineProject({ clips: [
            { id: "first", nodeId: "v", kind: "video", trackId: "video-1", sourceStartMs: 1000, startMs: 0, durationMs: 1000 },
            { id: "second", nodeId: "v", kind: "video", trackId: "video-1", sourceStartMs: 2000, startMs: 3000, durationMs: 1000 },
        ] });
        const projected = syncTimelineSubtitleClips(cut, [video]);
        const captions = projected.clips.filter((c) => c.kind === "subtitle");
        expect(captions.map((c) => [c.startMs, c.durationMs])).toEqual([[500, 500], [3000, 500]]);
        expect(captions[0].id).not.toBe(captions[1].id);
        captions[0].text = "人工修订";
        const restored = syncTimelineSubtitleClips(reloadedTimeline({ timeline: projected }), [video]);
        expect(restored.clips).toEqual(projected.clips);
        const cleared = syncNodeSubtitlesToTimeline(restored, "v", []);
        expect(syncTimelineSubtitleClips(normalizeTimelineProject(cleared), [video]).clips).toEqual(cut.clips);
    });

    test("默认轨道保留静音、隐藏与锁定，显式零音量不丢失", () => {
        const source = sampleTimeline();
        source.tracks[0].locked = true;
        source.tracks[1].muted = true;
        source.tracks[2].visible = false;
        source.clips[0].volume = 0;
        const loaded = normalizeTimelineProject(reloadedTimeline({ timeline: source }));
        expect(loaded.tracks).toEqual(source.tracks);
        expect(loaded.clips[0].volume).toBe(0);
    });

    test("saved timeline clips, tracks and duration survive JSON save/load", () => {
        const previous = useCanvasStore.getState().projects;
        try {
            withCanvasStorePersistenceSuppressed(() => {
                useCanvasStore.setState({ projects: [] });
                const id = useCanvasStore.getState().createProject("验收画布");
                const timeline = sampleTimeline();
                useCanvasStore.getState().updateProject(id, { timeline });
                const stored = useCanvasStore.getState().openProject(id);
                const loaded = reloadedTimeline(stored);
                expect(loaded.durationMs).toBe(5600);
                expect(loaded.clips).toHaveLength(1);
                expect(loaded.clips[0]).toMatchObject({
                    id: "clip-audio-1",
                    kind: "audio",
                    nodeId: "7vvfM674HnenwTekmj88V",
                    trackId: "audio-1",
                    startMs: 0,
                    durationMs: 5600,
                });
                expect(loaded.tracks.map((track) => track.kind)).toEqual(["video", "audio", "subtitle"]);
            });
        } finally {
            withCanvasStorePersistenceSuppressed(() => useCanvasStore.setState({ projects: previous }));
        }
    });

    test("later node-only persist does not drop the saved timeline document", () => {
        const previous = useCanvasStore.getState().projects;
        try {
            withCanvasStorePersistenceSuppressed(() => {
                useCanvasStore.setState({ projects: [] });
                const id = useCanvasStore.getState().createProject("验收画布");
                useCanvasStore.getState().updateProject(id, { timeline: sampleTimeline() });
                useCanvasStore.getState().updateProject(id, {
                    nodes: [{ id: "7vvfM674HnenwTekmj88V", type: "audio", title: "旁白", position: { x: 0, y: 0 }, width: 320, height: 120, metadata: { durationMs: 5600 } }] as never,
                });
                const loaded = reloadedTimeline(useCanvasStore.getState().openProject(id));
                expect(loaded.durationMs).toBe(5600);
                expect(loaded.clips[0]?.nodeId).toBe("7vvfM674HnenwTekmj88V");
                expect(loaded.tracks).toHaveLength(3);
            });
        } finally {
            withCanvasStorePersistenceSuppressed(() => useCanvasStore.setState({ projects: previous }));
        }
    });

    test("timeline dialog does not close when save rejects", async () => {
        let closed = false;
        const error = await runTimelineDialogSaveAttempt(
            async () => {
                throw new Error("画布后端持久化失败");
            },
            () => {
                closed = true;
            },
        );
        expect(closed).toBe(false);
        expect((error as Error).message).toBe("画布后端持久化失败");
        closed = false;
        const ok = await runTimelineDialogSaveAttempt(
            async () => undefined,
            () => {
                closed = true;
            },
        );
        expect(ok).toBeUndefined();
        expect(closed).toBe(true);
    });

    test("timeline dialog subtitle does not expose an implementation phase", () => {
        const source = readFileSync(new URL("../src/components/canvas/canvas-timeline-dialog.tsx", import.meta.url), "utf8");
        expect(source).toContain("多轨时间线");
        expect(source).not.toContain("第二期 ·");
        expect(source).toContain("loading={saving}");
        expect(source).toContain("if (saving) return");
    });

    test("all dialog close controls guard finalization and rendering cancellation aborts", () => {
        const source = readFileSync(new URL("../src/components/canvas/canvas-timeline-dialog.tsx", import.meta.url), "utf8");
        expect(source).toContain("onCancel={handleClose}");
        expect(source).toContain("disabled={saving || finalizingExport} onClick={handleClose}");
        expect(source).not.toContain("onClick={onClose}");
        expect(source).toContain("disabled={saving || exporting || !draft.clips.length} onClick={() => void handleSave()}");
        const close = source.slice(source.indexOf("const handleClose ="), source.indexOf("const handleSave ="));
        expect(close).toContain("if (saving || finalizingExportRef.current) return");
        expect(close.indexOf("exportControllerRef.current?.abort()")).toBeLessThan(close.indexOf("onClose()"));
        const save = source.slice(source.indexOf("const handleSave ="), source.indexOf("const runExport ="));
        expect(save.indexOf("if (exportControllerRef.current) return")).toBeLessThan(save.indexOf("runTimelineDialogSaveAttempt"));
        expect(source).toContain("if (!finalizingExportRef.current) exportControllerRef.current?.abort()");
        expect(source).toMatch(/finalizingExportRef.current = true;\s+setFinalizingExport\(true\)/);
        for (const action of ["desktop.SaveTimelineSubtitles", "saveOwnedOrBrowserBlob", "savePackage", "onAttachRenderedVideo", "downloadOwnedOrBrowserMedia", "saveOwnedOrBrowserVideoBlob", "onCreateAssembledNode"]) {
            const start = source.indexOf("await " + action + "(");
            expect(start).toBeGreaterThan(0);
            expect(source.slice(start - 540, start)).toContain("beginExportFinalization()");
        }
        expect(source).toContain("finalizingExportRef.current = false;");
    });
});
