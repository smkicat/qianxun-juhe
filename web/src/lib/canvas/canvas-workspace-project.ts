export type CanvasWorkspaceProjectRecord = {
    id: string;
    createdAt: string;
    updatedAt: string;
    workspaceProjectId?: string;
    canvasTitle?: string;
    libraryArchivedAt?: string;
};

/**
 * Legacy canvas documents predate project grouping. Treating a missing owner
 * as the canvas itself prevents unrelated historical canvases from collapsing
 * into one project during hydration.
 */
export function canvasWorkspaceProjectId(canvas: Pick<CanvasWorkspaceProjectRecord, "id" | "workspaceProjectId">) {
    return canvas.workspaceProjectId?.trim() || canvas.id;
}

export function listCanvasWorkspaceProjectCanvases<T extends CanvasWorkspaceProjectRecord>(canvases: readonly T[], currentCanvasId: string): T[] {
    const current = canvases.find((canvas) => canvas.id === currentCanvasId);
    if (!current) return [];
    const workspaceProjectId = canvasWorkspaceProjectId(current);
    return canvases
        .filter((canvas) => canvasWorkspaceProjectId(canvas) === workspaceProjectId)
        .slice()
        .sort((left, right) => {
            if (left.id === workspaceProjectId) return -1;
            if (right.id === workspaceProjectId) return 1;
            return compareCanvasCreationOrder(left, right);
        });
}

export function listCanvasWorkspaceProjectRoots<T extends CanvasWorkspaceProjectRecord>(canvases: readonly T[]): T[] {
    return groupCanvasWorkspaceProjects(canvases).filter(({ root }) => !root.libraryArchivedAt).map(({ root }) => root);
}

export function groupCanvasWorkspaceProjects<T extends CanvasWorkspaceProjectRecord>(canvases: readonly T[]) {
    const groups = new Map<string, T[]>();
    for (const canvas of canvases) {
        const workspaceProjectId = canvasWorkspaceProjectId(canvas);
        const group = groups.get(workspaceProjectId);
        if (group) group.push(canvas);
        else groups.set(workspaceProjectId, [canvas]);
    }
    return [...groups.entries()].map(([workspaceProjectId, group]) => ({
        root: group.find((canvas) => canvas.id === workspaceProjectId) || group.slice().sort(compareCanvasCreationOrder)[0],
        canvases: group,
    }));
}

/** Collect media across every canvas in the workspace, before choosing a cover. */
export function previewNodesForWorkspaceProject<T extends CanvasWorkspaceProjectRecord & { nodes: Array<{ type: string; metadata?: { storageKey?: string; content?: string; previewContent?: string; videoPreview?: { content?: string; storageKey?: string } } }> }>(canvases: readonly T[], projectId: string): T["nodes"] {
    return canvases
        .filter((canvas) => canvasWorkspaceProjectId(canvas) === projectId)
        .flatMap((canvas) => canvas.nodes)
        .filter((node) => (node.type === "image" || node.type === "video") && Boolean(node.metadata?.storageKey || node.metadata?.content || node.metadata?.previewContent || node.metadata?.videoPreview?.content || node.metadata?.videoPreview?.storageKey)) as T["nodes"];
}

export function canvasIdsForWorkspaceProjects<T extends CanvasWorkspaceProjectRecord>(canvases: readonly T[], selectedCanvasIds: readonly string[]): string[] {
    const selectedWorkspaceProjectIds = new Set(selectedCanvasIds.flatMap((id) => {
        const canvas = canvases.find((item) => item.id === id);
        return canvas ? [canvasWorkspaceProjectId(canvas)] : [];
    }));
    return canvases
        .filter((canvas) => selectedWorkspaceProjectIds.has(canvasWorkspaceProjectId(canvas)))
        .slice()
        .sort(compareCanvasCreationOrder)
        .map((canvas) => canvas.id);
}

function compareCanvasCreationOrder(left: CanvasWorkspaceProjectRecord, right: CanvasWorkspaceProjectRecord) {
    const created = left.createdAt.localeCompare(right.createdAt);
    return created || left.id.localeCompare(right.id);
}

const canvasNames = new Intl.Collator("zh-CN", { numeric: true, sensitivity: "base" });

// Assign fallback numbers before sorting so a rename never renumbers siblings.
export function workspaceCanvasOptions(canvases: readonly CanvasWorkspaceProjectRecord[]) {
    return canvases.map((canvas, index) => ({
        id: canvas.id,
        title: canvas.canvasTitle?.trim() || `画布 ${index + 1}`,
    })).sort((a, b) => canvasNames.compare(a.title, b.title));
}

export function nextWorkspaceCanvasTitle(canvases: readonly CanvasWorkspaceProjectRecord[]) {
    const names = workspaceCanvasOptions(canvases).map(({ title }) => title);
    let episode = 0;
    let digits = 0;
    for (const name of names) {
        const match = /^第\s*(\d{1,8})\s*集$/.exec(name);
        if (match && Number(match[1]) > episode) {
            episode = Number(match[1]);
            digits = match[1].startsWith("0") ? match[1].length : 0;
        }
    }
    if (episode) return `第${String(episode + 1).padStart(digits, "0")}集`;
    const used = new Set(names);
    let number = names.length + 1;
    while (used.has(`画布 ${number}`)) number++;
    return `画布 ${number}`;
}
