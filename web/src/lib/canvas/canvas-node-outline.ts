import { canvasNodeSearchTerms } from "@/lib/canvas/canvas-node-search";
import { isFrameNode } from "@/lib/canvas/canvas-frame";
import { getNodeListLabel } from "@/lib/canvas/node-registry";
import type { CanvasNodeData } from "@/types/canvas";

export type OutlineRow = {
    node: CanvasNodeData;
    depth: number;
    groupId: string;
    ancestors: string[];
    childCount: number;
    collapsed: boolean;
};

export function buildCanvasOutline(nodes: CanvasNodeData[]) {
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const children = new Map<string, CanvasNodeData[]>();
    const types = new Map<string, string>();
    const groups: CanvasNodeData[] = [];
    const roots: CanvasNodeData[] = [];
    for (const node of nodes) {
        if (!types.has(node.type)) types.set(node.type, getNodeListLabel(node.type));
        if (isFrameNode(node)) {
            groups.push(node);
            roots.push(node);
            continue;
        }
        // A frame can contain a batch root. Only individual results can
        // descend from that root, so even stale circular IDs stay finite.
        const batch = node.metadata?.batchRootId && !node.metadata.isBatchRoot
            ? byId.get(node.metadata.batchRootId) : undefined;
        const parent = batch?.metadata?.isBatchRoot && !isFrameNode(batch)
            ? batch : node.parentId ? byId.get(node.parentId) : undefined;
        if (!parent || (!parent.metadata?.isBatchRoot && !isFrameNode(parent)) || parent.id === node.id) {
            roots.push(node);
            continue;
        }
        const list = children.get(parent.id);
        if (list) list.push(node);
        else children.set(parent.id, [node]);
    }
    const rows: OutlineRow[] = [];
    const append = (node: CanvasNodeData, ancestors: string[], groupId: string) => {
        const nested = children.get(node.id) ?? [];
        if (node.metadata?.isBatchRoot && nested.length > 1) {
            const order = new Map(node.metadata.batchChildIds?.map((id, index) => [id, index]));
            nested.sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity));
        }
        const collapsed = isFrameNode(node) ? Boolean(node.metadata?.frame?.collapsed) : !node.metadata?.imageBatchExpanded;
        rows.push({ node, depth: ancestors.length, groupId, ancestors, childCount: nested.length, collapsed: Boolean(nested.length && collapsed) });
        if (nested.length) {
            const path = [...ancestors, node.id];
            for (const child of nested) append(child, path, groupId);
        }
    };
    for (const node of roots) append(node, [], isFrameNode(node) ? node.id : "");
    return { rows, groups, types };
}

export function filterCanvasOutline(rows: OutlineRow[], query: string, type: string, groupId: string | null) {
    const term = query.trim().toLocaleLowerCase();
    const filtering = Boolean(term || type || groupId !== null);
    const matches = new Set<string>();
    const context = new Set<string>();
    const collapsed = new Set<string>();
    for (const row of rows) {
        const node = row.node;
        if (!filtering) {
            if (row.ancestors.some((id) => collapsed.has(id))) continue;
            if (row.collapsed) collapsed.add(node.id);
        }
        if (groupId !== null && row.groupId !== groupId) continue;
        if (type && node.type !== type) continue;
        if (term && !canvasNodeSearchTerms(node).some((value) => value.toLocaleLowerCase().includes(term))) continue;
        matches.add(node.id);
        if (filtering) for (const id of row.ancestors) context.add(id);
    }
    return { matches, rows: rows.filter(({ node }) => matches.has(node.id) || context.has(node.id)) };
}

export function outlineSelection(rows: OutlineRow[], matches: ReadonlySet<string>, selected: ReadonlySet<string>,
    index: number, anchor: string | undefined, toggle: boolean, range: boolean) {
    const id = rows[index].node.id;
    const start = range && anchor ? rows.findIndex((row) => row.node.id === anchor) : -1;
    const next = new Set(toggle ? selected : []);
    if (start >= 0) {
        for (let i = Math.min(start, index); i <= Math.max(start, index); i++) {
            const target = rows[i].node.id;
            if (matches.has(target) || target === id) next.add(target);
        }
    } else if (toggle && next.has(id)) next.delete(id);
    else next.add(id);
    return next;
}

// The canvas and the outline share the same collapsed state. A selection
// revealed through a filter may have both a frame and a batch to expand.
export function collapsedContainersFor(byId: ReadonlyMap<string, CanvasNodeData>, ids: ReadonlySet<string>) {
    const frames = new Set<string>();
    const batches = new Set<string>();
    for (const id of ids) {
        const node = byId.get(id);
        const rootId = node?.metadata?.batchRootId;
        const batch = rootId ? byId.get(rootId) : undefined;
        if (batch?.metadata?.isBatchRoot && !batch.metadata.imageBatchExpanded) batches.add(batch.id);
        for (const parentId of [node?.parentId, batch?.parentId]) {
            if (parentId && byId.get(parentId)?.metadata?.frame?.collapsed) frames.add(parentId);
        }
    }
    return { frames, batches };
}
