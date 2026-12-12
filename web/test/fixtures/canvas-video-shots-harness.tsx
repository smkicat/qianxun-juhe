import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { ConfigProvider, theme } from "antd";
import { createCanvasNode } from "@/lib/canvas/canvas-project-domain";
import { createVideoShotNodes } from "@/lib/canvas/canvas-video-shots";
import { captureUserScope } from "@/lib/user-scope-guard";
import { useCanvasHistory, type CanvasHistorySnapshot } from "@/pages/canvas/use-canvas-history";
import { VideoShotDialog } from "@/pages/canvas/video-shot-dialog";
import { CanvasNodeType } from "@/types/canvas";

const scope = captureUserScope();
const source = createCanvasNode(CanvasNodeType.Video, { x: 100, y: 100 });
const initial: CanvasHistorySnapshot = { nodes: [source], connections: [], chatSessions: [], activeChatId: null,
    canvasAppearance: { mode: "light" }, backgroundMode: "dots", showImageInfo: false };
const noop = () => {};

function Harness() {
    const [nodes, setNodes] = useState(initial.nodes);
    const [connections, setConnections] = useState(initial.connections);
    const [open, setOpen] = useState(true);
    const { historyState, undoCanvas, redoCanvas, resetHistory } = useCanvasHistory({
        ...initial, nodes, connections, setNodes, setConnections, projectLoaded: true, setChatSessions: noop,
        setActiveChatId: noop, applyCanvasAppearance: noop, setBackgroundMode: noop, setShowImageInfo: noop,
        setSelectedNodeIds: noop, setSelectedConnectionId: noop, setContextMenu: noop,
    });
    useEffect(() => { resetHistory(initial); }, [resetHistory]);
    return <ConfigProvider theme={{ algorithm: location.search === "?dark" ? theme.darkAlgorithm : theme.defaultAlgorithm }}>
        {open && <VideoShotDialog resourceId="original" scope={scope} onClose={() => setOpen(false)} onInsert={async (shots) => {
            const { board, media, links } = createVideoShotNodes(source, nodes, shots);
            setNodes([...nodes, board, ...media]);
            setConnections(links);
            setOpen(false);
        }} />}
        <button disabled={!historyState.canUndo} onClick={undoCanvas}>undo</button>
        <button disabled={!historyState.canRedo} onClick={redoCanvas}>redo</button>
        <output>{JSON.stringify({nodes, connections})}</output>
    </ConfigProvider>;
}

createRoot(document.getElementById("root")!).render(<Harness />);
