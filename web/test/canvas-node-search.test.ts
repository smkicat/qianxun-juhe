import { describe, expect, test } from "bun:test";

import { canvasNodeMaterialSummary, canvasNodeSearchContext, canvasNodeSearchTimes, searchCanvasNodes } from "@/lib/canvas/canvas-node-search";
import { normalizeCanvasNodeTimestamps, stampCanvasNodeChanges, updateCanvasNodes } from "@/lib/canvas/canvas-node-timestamps";
import { CanvasNodeType, type CanvasNodeData } from "@/types/canvas";
import { buildCanvasOutline, collapsedContainersFor, filterCanvasOutline, outlineSelection } from "@/lib/canvas/canvas-node-outline";
import { appendOutlineReferences, consumeOutlineDrag, startOutlineDrag } from "@/lib/canvas/canvas-outline-reference";
import { buildCanvasAgentMentionReferences } from "@/lib/canvas/canvas-resource-references";
import { captureUserScope } from "@/lib/user-scope-guard";

function node(id: string, patch: Partial<CanvasNodeData> = {}): CanvasNodeData {
    return {
        id,
        type: CanvasNodeType.Image,
        title: id,
        position: { x: 0, y: 0 },
        width: 320,
        height: 180,
        metadata: {},
        ...patch,
    };
}

describe("node outline", () => {
    const nodes = [
        node("group", { type: CanvasNodeType.Frame, metadata: { frame: { collapsed: true, expandedWidth: 300, expandedHeight: 400 } } }),
        node("batch", { parentId: "group", metadata: { isBatchRoot: true, batchChildIds: ["b", "a"], imageBatchExpanded: false } }),
        node("a", { metadata: { batchRootId: "batch", model: "test-model", assetTags: ["海边"] } }),
        node("b", { metadata: { batchRootId: "batch", assetTags: ["海边"], content: "https://media.invalid/hidden.jpg" } }),
        node("other", { type: CanvasNodeType.Video, metadata: { assetTags: ["海边"] } }),
        node("orphan", { parentId: "gone" }),
    ];
    test("group and batch filters reveal ordered descendants without mutating the canvas", () => {
        const before = structuredClone(nodes);
        const all = buildCanvasOutline(nodes);
        expect(filterCanvasOutline(all.rows, "", "", null).rows.map((row) => row.node.id)).toEqual(["group", "other", "orphan"]);
        const found = filterCanvasOutline(all.rows, "海边", "image", "group");
        expect([...found.matches]).toEqual(["b", "a"]);
        expect(found.rows.map((row) => [row.node.id, row.depth])).toEqual([["group", 0], ["batch", 1], ["b", 2], ["a", 2]]);
        expect([...filterCanvasOutline(all.rows, "test-model", "", null).matches]).toEqual(["a"]);
        expect([...filterCanvasOutline(all.rows, "hidden.jpg", "", null).matches]).toEqual([]);
        expect([...filterCanvasOutline(all.rows, "", "", "").matches]).toEqual(["other", "orphan"]);
        const targets = collapsedContainersFor(new Map(nodes.map((n) => [n.id, n])), found.matches);
        expect([...targets.frames]).toEqual(["group"]);
        expect([...targets.batches]).toEqual(["batch"]);
        expect(nodes).toEqual(before);
    });
    test("range selection follows filtered order without implicitly selecting context rows", () => {
        const found = filterCanvasOutline(buildCanvasOutline(nodes).rows, "海边", "", null);
        const range = outlineSelection(found.rows, found.matches, new Set(), 2, "other", false, true);
        expect([...range]).toEqual(["b", "a", "other"]);
        expect([...outlineSelection(found.rows, found.matches, range, 3, "b", true, false)]).toEqual(["b", "other"]);
    });
    test("all matching rows are reachable even when quick search is capped", () => {
        const many = Array.from({ length: 2000 }, (_, i) => node("item-" + i));
        expect(filterCanvasOutline(buildCanvasOutline(many).rows, "item-", "", null).matches.size).toBe(2000);
    });
    test("drag handles can only add current, distinct references to the same canvas draft once", () => {
        let payload = "";
        const transfer = { setData: (_type: string, text: string) => { payload = text; }, getData: () => payload } as DataTransfer;
        const refs = buildCanvasAgentMentionReferences(nodes);
        startOutlineDrag(transfer, "first", ["a", "b", "b", "deleted"]);
        const request = consumeOutlineDrag(transfer)!;
        expect(consumeOutlineDrag(transfer)).toBeUndefined();
        const text = "查看 @[node:a]";
        expect(appendOutlineReferences(text, request, "first", refs)).toBe(text + " @[node:b] ");
        expect(appendOutlineReferences(text, request, "second", refs)).toBe(text);
        const changed = { ...request, scope: { ...captureUserScope(), epoch: request.scope.epoch + 1 } };
        expect(appendOutlineReferences(text, changed, "first", refs)).toBe(text);
        startOutlineDrag(transfer, "first", ["b"]);
        payload = "forged";
        expect(consumeOutlineDrag(transfer)).toBeUndefined();
    });
});

describe("canvas node timestamps", () => {
    test("legacy nodes receive the project timestamp baseline", () => {
        const normalized = normalizeCanvasNodeTimestamps([node("legacy")], {
            createdAt: "2026-08-01T01:00:00.000Z",
            updatedAt: "2026-08-20T02:00:00.000Z",
        });
        expect(normalized[0]?.createdAt).toBe("2026-08-01T01:00:00.000Z");
        expect(normalized[0]?.updatedAt).toBe("2026-08-20T02:00:00.000Z");
    });

    test("new nodes and meaningful edits receive timestamps without touching unchanged nodes", () => {
        const created = stampCanvasNodeChanges([], [node("new")], "2026-08-28T01:00:00.000Z");
        expect(created[0]).toMatchObject({ createdAt: "2026-08-28T01:00:00.000Z", updatedAt: "2026-08-28T01:00:00.000Z" });

        const unchanged = created[0]!;
        const edited = { ...unchanged, title: "新标题" };
        const updated = stampCanvasNodeChanges(created, [edited], "2026-08-28T02:00:00.000Z");
        expect(updated[0]?.createdAt).toBe("2026-08-28T01:00:00.000Z");
        expect(updated[0]?.updatedAt).toBe("2026-08-28T02:00:00.000Z");
    });

    test("media hydration does not pretend to be a user edit", () => {
        const previous = node("image", {
            createdAt: "2026-08-28T01:00:00.000Z",
            updatedAt: "2026-08-28T01:00:00.000Z",
            metadata: { storageKey: "resource:1", content: "resource:1" },
        });
        const hydrated = { ...previous, metadata: { ...previous.metadata, content: "blob:preview", naturalWidth: 1920, naturalHeight: 1080 } };
        const updated = stampCanvasNodeChanges([previous], [hydrated], "2026-08-28T02:00:00.000Z");
        expect(updated[0]?.updatedAt).toBe("2026-08-28T01:00:00.000Z");
    });

    test("batches media metadata updates while preserving untouched node references", () => {
        const first = node("first");
        const second = node("second");
        const nodes = [first, second];
        const next = updateCanvasNodes(nodes, new Map([
            ["first", (current) => ({ ...current, metadata: { ...current.metadata, naturalWidth: 1920 } })],
            ["second", (current) => ({ ...current, metadata: { ...current.metadata, naturalHeight: 1080 } })],
        ]), "2026-08-28T03:00:00.000Z");
        expect(next).not.toBe(nodes);
        expect(next[0]).not.toBe(first);
        expect(next[1]).not.toBe(second);
        expect(next[0].metadata?.naturalWidth).toBe(1920);
        expect(next[1].metadata?.naturalHeight).toBe(1080);
    });
});

describe("canvas node search", () => {
    test("defaults to recently edited order and searches model or tags", () => {
        const older = node("older", { updatedAt: "2026-08-20T01:00:00.000Z", metadata: { model: "wan-video", assetTags: ["夜景"] } });
        const newer = node("newer", { updatedAt: "2026-08-28T01:00:00.000Z", metadata: { model: "seedance" } });
        expect(searchCanvasNodes([older, newer], "").map((item) => item.id)).toEqual(["newer", "older"]);
        expect(searchCanvasNodes([older, newer], "夜景").map((item) => item.id)).toEqual(["older"]);
        expect(searchCanvasNodes([older, newer], "seedance").map((item) => item.id)).toEqual(["newer"]);
    });

    test("summaries expose useful media metadata without leaking data URLs into context", () => {
        const image = node("image", {
            createdAt: "2026-08-28T01:00:00.000Z",
            updatedAt: "2026-08-28T02:00:00.000Z",
            metadata: { content: "data:image/png;base64,AAAA", naturalWidth: 1920, naturalHeight: 1080, bytes: 2 * 1024 * 1024, model: "image-model" },
        });
        expect(canvasNodeMaterialSummary(image)).toContain("1920×1080");
        expect(canvasNodeSearchContext(image)).toBe("图片节点");
        expect(canvasNodeSearchTimes(image)).toMatchObject({ createdAt: image.createdAt, updatedAt: image.updatedAt });
    });

    test("indexes textual node body so name-or-content search can find 123", () => {
        const text = node("note", { type: CanvasNodeType.Text, title: "备注", metadata: { content: "123" } });
        const markdown = node("doc", { type: CanvasNodeType.Markdown, title: "说明", metadata: { content: "abc 123 xyz" } });
        expect(searchCanvasNodes([text, markdown], "123").map((item) => item.id)).toEqual(["note", "doc"]);
    });

    test("does not index media URLs stored in metadata.content", () => {
        const video = node("clip", { type: CanvasNodeType.Video, title: "镜头A", metadata: { content: "blob:http://localhost/unique-media-token-xyz" } });
        const image = node("pic", { type: CanvasNodeType.Image, title: "图片A", metadata: { content: "data:image/png;base64,AAAA123TOKEN" } });
        const audio = node("snd", { type: CanvasNodeType.Audio, title: "音效A", metadata: { content: "blob:http://localhost/audio-secret-url" } });
        expect(searchCanvasNodes([video, image, audio], "unique-media-token-xyz")).toEqual([]);
        expect(searchCanvasNodes([video, image, audio], "AAAA123TOKEN")).toEqual([]);
        expect(searchCanvasNodes([video, image, audio], "audio-secret-url")).toEqual([]);
        expect(searchCanvasNodes([video, image, audio], "123")).toEqual([]);
    });
});
