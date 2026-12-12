import { nanoid } from "nanoid";
import { canvasNodeMentionToken, type CanvasResourceReference } from "@/lib/canvas/canvas-resource-references";
import { captureUserScope, userScopeMatches, type CapturedUserScope } from "@/lib/user-scope-guard";

export const OUTLINE_DRAG_TYPE = "application/x-qianxun-canvas-outline";
export type OutlineReference = { canvasId: string; nodeIds: string[]; scope: CapturedUserScope };

// Only a one-use handle leaves the document. A drop from another window,
// project or account cannot introduce node IDs into the current draft.
let drag: { handle: string; request: OutlineReference } | undefined;

export function startOutlineDrag(data: DataTransfer, canvasId: string, nodeIds: string[]) {
    const handle = nanoid();
    drag = { handle, request: { canvasId, nodeIds, scope: captureUserScope() } };
    data.effectAllowed = "copy";
    data.setData(OUTLINE_DRAG_TYPE, handle);
}

export function clearOutlineDrag() {
    drag = undefined;
}

export function consumeOutlineDrag(data: DataTransfer) {
    const pending = drag;
    clearOutlineDrag();
    return pending && pending.handle === data.getData(OUTLINE_DRAG_TYPE) ? pending.request : undefined;
}

export function appendOutlineReferences(draft: string, request: OutlineReference, canvasId: string, references: CanvasResourceReference[]) {
    if (!canvasId || request.canvasId !== canvasId || !userScopeMatches(request.scope)) return draft;
    const valid = new Set(references.filter((ref) => ref.active && ref.mentionToken === canvasNodeMentionToken(ref.nodeId)).map((ref) => ref.nodeId));
    const existing = new Set(draft.match(/@\[node:[^\]\s]+\]/g));
    const tokens = [...new Set(request.nodeIds)].filter((id) => valid.has(id) && !/[\[\]\s]/.test(id))
        .map(canvasNodeMentionToken).filter((token) => !existing.has(token));
    if (!tokens.length) return draft;
    return draft + (draft && !/\s$/.test(draft) ? " " : "") + tokens.join(" ") + " ";
}
