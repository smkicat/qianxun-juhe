import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { App } from "antd";
import { AgentConnectPanel } from "@/pages/agents/agent-connect-panel";
import { useCanvasAssistant } from "@/pages/canvas/use-canvas-assistant";
import { CanvasAssistantSidebar } from "@/pages/canvas/canvas-assistant-sidebar";
import { CanvasNodeOutline } from "@/components/canvas/canvas-node-outline";
import { buildCanvasAgentMentionReferences } from "@/lib/canvas/canvas-resource-references";
import type { OutlineReference } from "@/lib/canvas/canvas-outline-reference";
import { CanvasNodeType, type CanvasNodeData } from "@/types/canvas";
import { configureApiRuntime } from "@/services/api/request";
import { hydrateModelConfig } from "@/services/model-config-repository";
import { resourceFileUrl, resourceStorageKey } from "@/services/api/resources";
import { useAssetStore } from "@/stores/use-asset-store";
import { captureUserScope } from "@/lib/user-scope-guard";
import { setActiveUserScope } from "@/lib/user-scope";
import { appQueryClient } from "@/lib/query-client";
import { assetLibraryQueryKey } from "@/components/assets/asset-view-session";
import { isNativeDesktopRuntime } from "@/lib/runtime-mode";
import { readAssistantInputDraft } from "@/services/assistant-attachments";
import "@/pages/canvas/canvas-assistant-sidebar.css";

configureApiRuntime(location.origin + "/api", "synthetic-desktop-preview");
await hydrateModelConfig();
const initialAssetQuery = assetLibraryQueryKey(captureUserScope(), "fixture");
const changedCanvases: string[] = [], locatedNodes: string[][] = [];
appQueryClient.setQueryData(initialAssetQuery, { total: 0 });
Object.assign(window, { assistantInputFixture: {
    assets: () => useAssetStore.getState().assets.map(asset => ({ id: asset.id, title: asset.title, kind: asset.kind, data: asset.data })),
    draft: () => readAssistantInputDraft("input-canvas", captureUserScope()),
    nativeLocal: isNativeDesktopRuntime,
    libraryInvalidated: () => appQueryClient.getQueryState(initialAssetQuery)?.isInvalidated,
    changedCanvases: () => [...changedCanvases],
    locatedNodes: () => [...locatedNodes],
    switchScope: async (scope = "other-workspace") => { await fetch("/test/asset-scope", { method: "POST", body: JSON.stringify({ scope }) }); setActiveUserScope(scope); useAssetStore.setState({ assets: [] }); },
} });
const withOutline = location.search === "?outline";
const outlineNodes: CanvasNodeData[] = Array.from({ length: 120 }, (_, index) => ({
    id: "text-" + index, type: CanvasNodeType.Text, title: "片段 " + index,
    position: { x: index * 300, y: 42 }, width: 280, height: 180, metadata: { content: "镜头说明 " + index },
}));

function Harness() {
    const [selection, select] = useState(new Set<string>());
    const [pending, setPending] = useState<OutlineReference | null>(null);
    const [externalOpen, setExternalOpen] = useState(false);
    const assistant = useCanvasAssistant({ canvasId: "input-canvas", onCanvasChanged: canvasId => { changedCanvases.push(canvasId); } });
    return <App><div style={{ height: "100vh", width: "100%", display: "flex" }}>
        {withOutline && <><style>{'[aria-label="节点大纲"] {width:280px} #canvas-outline-list{height:360px;overflow:auto} #canvas-outline-list>div{position:relative} [role="treeitem"]{position:absolute;top:0;left:0;width:100%}'}</style>
            <CanvasNodeOutline canvasId="input-canvas" nodes={outlineNodes} selected={selection} readOnly={false}
                onSelect={select} onToggle={() => {}} onClose={() => {}}
                onReference={(nodeIds) => setPending({ canvasId: "input-canvas", nodeIds, scope: captureUserScope() })} />
        </>}
        <CanvasAssistantSidebar assistant={assistant} canvasTitle="附件流程验证" dockable readOnly={false}
        outlineReference={pending} onOutlineHandled={() => setPending(null)}
        selectedNodeIds={[...selection]} references={withOutline ? buildCanvasAgentMentionReferences(outlineNodes) : [{ id: "node:n1", nodeId: "n1", kind: "image", label: "画布人像", title: "画布人像", active: true, storageKey: resourceStorageKey("existing"), previewUrl: resourceFileUrl("existing") }]}
        onLocateNodes={nodeIds => { locatedNodes.push(nodeIds); }} onRunProposal={() => {}} onOpenModelSettings={() => {}} /></div>
        <button style={{ position: "fixed", left: 4, top: 4 }} onClick={() => setExternalOpen(true)}>连接外部 Agent</button>
        {externalOpen ? <AgentConnectPanel kind="codex" onClose={() => setExternalOpen(false)} onConfigured={() => {}} verifiedClientIds={[]} onBusyChange={() => {}} /> : null}
    </App>;
}
createRoot(document.getElementById("root")!).render(<QueryClientProvider client={appQueryClient}><Harness /></QueryClientProvider>);
