import { createRoot } from "react-dom/client";
import { App } from "antd";
import { EditorStoreProvider } from "../../src/components/editor/editor-context";
import { SlotStack } from "../../src/components/editor/editor-slot-stack";
import { registerEditorSlot } from "../../src/lib/plugins/editor-slot-registry";
import { registerPlugin, unregisterPlugin } from "../../src/lib/plugins/plugin-registry";
import { createEditorStore } from "../../src/stores/editor/editor-store";
import { EditorExport } from "../../src/lib/plugins/builtin/editor/editor-export";
import { CanvasTimelineDialog } from "../../src/components/canvas/canvas-timeline-dialog";
import { receipt } from "./timeline-ui-runtime";
import type { CanvasNodeData } from "../../src/types/canvas";
import type { TimelineProject } from "../../src/types/timeline";

const project: TimelineProject = {
    version: 2, durationMs: 6000,
    tracks: ["video", "voice", "bgm"].map((id, order) => ({ id, kind: id === "video" ? "video" : "audio", label: id, order })),
    clips: ["video", "voice", "bgm"].map((id) => ({
        id, nodeId: id, trackId: id, kind: id === "video" ? "video" : "audio",
        startMs: id === "voice" ? 1000 : 0, durationMs: id === "voice" ? 2000 : 6000,
        directMedia: { id, kind: id === "video" ? "video" : "audio", title: id, content: `data:${id === "video" ? "video/mp4" : "audio/wav"};base64,AA==` },
    })),
};
const node = { id: "video", type: "video", title: "测试成片", metadata: {}, x: 0, y: 0, width: 320, height: 180 } as CanvasNodeData;
const store = createEditorStore();
store.getState().load(project);
HTMLAnchorElement.prototype.click = function () { receipt.downloads++; };
const root = createRoot(document.getElementById("root")!);
Object.assign(window, { timelineFixture: { receipt, unmount: () => root.unmount() } });
function SlotFixture() {
    function add(id: string, canEdit: boolean) {
        registerPlugin({ manifest: {
            apiVersion: "beeftv.plugin/v2", id, name: id, version: "1.0.0", author: "fixture", description: "editor test",
            surfaces: ["fullscreen"], permissions: canEdit ? ["timeline.command"] : ["timeline.read"],
            trusted: true, runtime: { backend: "trusted-backend", web: "declarative" },
            contributes: { editorSlots: [{ slot: "subtitle-tool" }] },
        } });
    }
    function activate() {
        add("working", true);
        registerEditorSlot({ pluginId: "working", slot: "subtitle-tool", render: () => <input aria-label="draft" /> });
        add("denied", false);
        registerEditorSlot({ pluginId: "denied", slot: "subtitle-tool", render: () => <span>unauthorized</span> });
        add("broken", true);
        registerEditorSlot({ pluginId: "broken", slot: "subtitle-tool", render: () => { throw Error("private fixture failure"); } });
    }
    return <>
        <button onClick={activate}>activate</button>
        <button onClick={() => registerEditorSlot({ pluginId: "broken", slot: "subtitle-tool", render: () => <span>recovered</span> })}>replace</button>
        <button onClick={() => ["working", "denied", "broken"].forEach(unregisterPlugin)}>unload</button>
        <SlotStack slot="subtitle-tool" emptyHint="no panels" />
    </>;
}
const mode = new URLSearchParams(location.search).get("mode");
root.render(<App>{mode === "slots" ? <SlotFixture /> : mode === "canvas" ?
    <CanvasTimelineDialog node={node} nodes={[]} timeline={project} open onClose={() => root.unmount()}
        onSave={() => {}} onSaveSubtitles={() => {}} onUploadLocalFiles={async () => []}
        onCreateAssembledNode={async () => { receipt.created++; return node; }} /> :
    <EditorStoreProvider store={store} host={{ projectId: "fixture", assets: [], refreshAssets: async () => [] }}><EditorExport /></EditorStoreProvider>
}</App>);
