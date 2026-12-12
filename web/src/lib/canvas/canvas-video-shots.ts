import { nanoid } from "nanoid";
import { createCanvasNode, createStoryboardRow } from "@/lib/canvas/canvas-project-domain";
import { reconcileStoryboardTargetConnections } from "@/lib/canvas/canvas-storyboard-materializer";
import { formatVideoFrameTime } from "@/lib/canvas/canvas-video-frame";
import { mediaResultMetadata } from "@/lib/canvas/canvas-node-semantics";
import { imageMetadata, videoMetadata } from "@/lib/canvas/canvas-generation-task-sync";
import { desktopMediaPath, resourceStorageKey } from "@/services/api/resources";
import type { VideoShot } from "@/services/api/video-shots";
import { CanvasNodeType, type CanvasNodeData, type CanvasConnection, type StoryboardRow } from "@/types/canvas";

export function createVideoShotNodes(source: CanvasNodeData, nodes: CanvasNodeData[], shots: VideoShot[]) {
    const right = nodes.reduce((edge, node) => Math.max(edge, node.position.x + node.width), source.position.x + source.width);
    const rows: StoryboardRow[] = [];
    const board = createCanvasNode(CanvasNodeType.Script, source.position, {
        workflowKind: "storyboard",
        storyboard: { rows, visibleColumns: ["shotNumber", "timeBeats", "durationSeconds", "plotDescription", "dialogue"], referenceNodeIds: [] },
    });
    board.title = `分镜表 · ${source.title || "原片"}`;
    board.position = { x: right + 120, y: source.position.y };
    const media: CanvasNodeData[] = [];
    let links: CanvasConnection[] = [{ id: nanoid(), fromNodeId: source.id, toNodeId: board.id, toHandleId: "storyboard:context" }];
    let y = board.position.y;
    shots.forEach((shot, index) => {
        const { width, height, startMs, endMs, frameId, videoId } = shot;
        const durationMs = endMs - startMs;
        const timeBeats = `${formatVideoFrameTime(startMs)} – ${formatVideoFrameTime(endMs)}`;
        const preview = { width, height, bytes: shot.frameBytes, url: desktopMediaPath(frameId), storageKey: resourceStorageKey(frameId), mimeType: "image/jpeg" };
        const frame = createCanvasNode(CanvasNodeType.Image, source.position, mediaResultMetadata("derived", {
            ...imageMetadata(preview), videoFrameSourceNodeId: source.id, videoFrameTimeMs: startMs + Math.floor(durationMs / 2),
        }));
        frame.title = `镜头 ${index + 1} · 代表帧`;
        frame.position = { x: board.position.x + board.width + 120, y };
        const clip = createCanvasNode(CanvasNodeType.Video, source.position, mediaResultMetadata("derived", {
            ...videoMetadata({ width, height, url: desktopMediaPath(videoId), storageKey: resourceStorageKey(videoId), bytes: shot.videoBytes,
                mimeType: "video/mp4", hasAudio: shot.hasAudio, durationMs, preview }),
            videoSegmentAction: "extract", videoSegmentSourceNodeId: source.id, videoSegmentIndex: index,
            videoSegmentStartMs: startMs, videoSegmentEndMs: endMs,
        }));
        clip.title = `镜头 ${index + 1} · ${timeBeats}`;
        clip.position = { x: frame.position.x + frame.width + 100, y };
        y += Math.max(frame.height, clip.height) + 96;
        const row = createStoryboardRow(index + 1, { timeBeats, durationSeconds: durationMs / 1000, videoNodeId: clip.id, imageNodeId: frame.id, status: "success" });
        rows.push(row);
        media.push(frame, clip);
        links = reconcileStoryboardTargetConnections(links, board, row, frame.id, []);
        links = reconcileStoryboardTargetConnections(links, board, row, clip.id, []);
    });
    return { board, media, links };
}
