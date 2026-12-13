import { createRoot } from "react-dom/client";
import { useRef, useState } from "react";
import { App } from "antd";
import { useCanvasMediaTools } from "@/pages/canvas/use-canvas-media-tools";
import { type CanvasUploadStatus, CanvasUploadStatusToast } from "@/pages/canvas/canvas-project-feedback";
import { canvasThemes } from "@/lib/canvas-theme";
import { nativeVideoPreview } from "@/services/api/video-edits";
import { resolveResourceVideoPlayback } from "@/services/resource-video-playback";
import { CanvasNodeType, type CanvasConnection, type CanvasNodeData } from "@/types/canvas";

const noop = () => {};
const source: CanvasNodeData = {
    id: "source", type: CanvasNodeType.Video, title: "原片", position: { x: 12, y: 10 }, width: 320, height: 180,
    metadata: { storageKey: "resource:original", content: "/api/resources/original/file", durationMs: 3000, hasAudio: true },
};

function Harness() {
    const [projectId, setProject] = useState("project-1");
    const [nodes, setNodes] = useState([source]);
    const [links, setLinks] = useState<CanvasConnection[]>([]);
    const [status, setStatus] = useState<CanvasUploadStatus | null>(null);
    const [playback, setPlayback] = useState<unknown>(null);
    const nodesRef = useRef(nodes);
    const connectionsRef = useRef(links);
    nodesRef.current = nodes;
    connectionsRef.current = links;
    const tools = useCanvasMediaTools({
        projectId, nodesRef, connectionsRef, selectedNodeIdsRef: useRef(new Set<string>()), setNodes, setConnections: setLinks,
        setSelectedNodeIds: noop, setSelectedConnectionId: noop, setDialogNodeId: noop, setContextMenu: noop, setHoveredNodeId: noop,
        setToolbarNodeId: noop, setRunningNodeId: noop, startGenerationRequest: () => new AbortController(), finishGenerationRequest: noop,
        bindGenerationTask: noop, startUploadStatus: (title, detail, total = 3, cancel) => {
            setStatus({ id: 1, title, detail, step: 1, total, cancel });
            return {
                update: (detail, step) => setStatus((s) => s && { ...s, detail, step }),
                done: (detail) => setStatus((s) => s && { ...s, detail: detail || "", done: true }),
                fail: (detail) => setStatus((s) => s && { ...s, detail: detail || "", error: true }),
            };
        },
    });
    return <>
        <button onClick={async () => setPlayback(await resolveResourceVideoPlayback("resource:original", "", new AbortController().signal))}>playback</button>
        <pre id="playback">{JSON.stringify(playback)}</pre>
        <button onClick={() => tools.confirmInlineVideoTrim(source, { startMs: 500, endMs: 1500 })}>trim</button>
        <button onClick={() => tools.cropVideoNode(source, { operation: "crop", crop: { x: 1, y: 2, width: 100, height: 70 } }, { width: 320, height: 180 })}>crop</button>
        {(["cover", "mosaic", "repair"] as const).map(operation => (
            <button key={operation} onClick={() => tools.cropVideoNode(source, {
                operation, regions: [{ x: 31, y: 13, width: 72, height: 21 }, { x: 132, y: 71, width: 52, height: 31 }],
            }, { width: 320, height: 180 })}>{operation}</button>
        ))}
        <button onClick={() => tools.extractVideoFrameAt(source, "last")}>frames</button>
        <button onClick={() => tools.extractAudioFromVideo(source)}>separate</button>
        <button onClick={() => setProject("project-2")}>switch</button>
        <button onClick={() => setNodes([{ ...source, metadata: { storageKey: "resource:other" } }])}>replace</button>
        {status && <CanvasUploadStatusToast status={status} theme={canvasThemes.light} />}
        <output data-finished={Boolean(status?.done || status?.error)}>{JSON.stringify({ projectId, nodes, links, status, preview: nativeVideoPreview(source.metadata) })}</output>
    </>;
}
createRoot(document.getElementById("root")!).render(<App><Harness /></App>);
