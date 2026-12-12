import { describe, expect, it } from "bun:test";

import { buildCanvasWorkflowOps, looksLikeWorkflowRequest } from "@/lib/canvas/canvas-workflow-builder";
import { applyCanvasOperations, canvasOperationPostconditionMessage, verifyCanvasOperations, type CanvasSnapshot } from "@/lib/canvas/canvas-operation-contract";
import { CanvasNodeType } from "@/types/canvas";
import { canvasStarters, directingStyles } from "@/lib/canvas/canvas-starters";
import { resolveStoryboardGenerationContext } from "@/lib/canvas/canvas-storyboard-context";
import { parseStyleProfile } from "@/lib/canvas/style-profile";
import { buildNodeMentionReferences, canvasNodeMentionToken, getContextResourceNodes } from "@/lib/canvas/canvas-resource-references";
import { expandStoryboardTextMentions } from "@/lib/canvas/canvas-project-domain";
import { buildStarterCanvas } from "@/services/canvas-starter";

const config = { imageModel: "image-model", videoModel: "video-model", audioModel: "audio-model" } as never;
const snapshot: CanvasSnapshot = { projectId: "p", title: "空画布", nodes: [], connections: [], selectedNodeIds: [], viewport: { x: 0, y: 0, k: 1 } };

describe("home starter projects", () => {
    it("keeps the original idea, creates editable shots and links the assistant to this project only", () => {
        const idea = "凌晨的渡口\n最后一班船靠岸";
        const ids = new Set<string>();
        for (const template of canvasStarters) {
            for (const style of directingStyles) {
                const { content: { nodes, connections }, draft } = buildStarterCanvas({
                    idea, template: template.value, style: style.value,
                });
                const [styleNode, brief, board] = nodes;
                const { projectStyle } = resolveStoryboardGenerationContext(nodes);
                expect(projectStyle.title).toBe(style.label);
                expect(parseStyleProfile(projectStyle.profileJson)?.prompt).toBe(projectStyle.prompt);
                expect(brief.metadata?.content).toBe(idea);
                expect(board.type).toBe(CanvasNodeType.Script);
                expect(getContextResourceNodes(board.id, nodes, connections)).toEqual([styleNode, brief]);
                expect(board.metadata?.storyboard?.referenceNodeIds).toEqual([styleNode.id, brief.id]);
                const prompt = expandStoryboardTextMentions(board.metadata!.composerContent!, buildNodeMentionReferences(board, nodes, connections));
                expect(prompt).toContain(idea);
                expect(prompt).toContain(projectStyle.prompt);
                expect(prompt).not.toContain("@[node:");
                expect(board.position.x).toBeGreaterThan(brief.position.x + brief.width);
                for (const node of nodes) {
                    expect(ids.has(node.id)).toBe(false);
                    ids.add(node.id);
                    expect(draft).toContain(canvasNodeMentionToken(node.id));
                }
                const rows = board.metadata!.storyboard!.rows;
                expect(rows.map(row => row.durationSeconds)).toEqual(template.shots.map(shot => shot[0]));
                expect(new Set(rows.map(row => row.id)).size).toBe(rows.length);
                for (const row of rows) {
                    expect(row.videoMotionPrompt).toContain(row.plotDescription);
                    if (style.direction) expect(row.videoMotionPrompt).toContain(style.direction);
                }
            }
        }
    });

    it("uses an explicit example only for named templates and rejects invalid input", () => {
        for (const plan of canvasStarters) {
            const build = () => buildStarterCanvas({ idea: "  ", template: plan.value, style: "auto" });
            if (plan.example) expect(build().content.nodes[1].metadata?.content).toBe(plan.example);
            else expect(build).toThrow();
        }
        expect(() => buildStarterCanvas({ idea: "a".repeat(4001), template: "idea", style: "auto" })).toThrow();
    });
});

describe("canvas workflow builder", () => {
    it("creates semantic media nodes, non-overlapping layout and real edges", () => {
        const ops = buildCanvasWorkflowOps({
            title: "搞笑修仙小说流水线",
            nodes: [
                { ref: "characters", kind: "character_cards", title: "角色拆分图片卡片", prompt: "拆分搞笑修仙小说中的主要角色，并生成角色图片卡片" },
                { ref: "views", kind: "character_three_view", title: "角色三视图", prompt: "基于角色卡片生成正面、侧面、背面三视图", referenceRefs: ["characters"] },
                { ref: "video", kind: "storyboard_video", title: "分镜剧情视频", prompt: "基于角色三视图制作分镜剧情视频", referenceRefs: ["views"] },
            ],
        }, snapshot, config);
        const after = applyCanvasOperations(snapshot, ops);
        const added = after.nodes.filter((node) => node.id.startsWith("agent-workflow-"));
        expect(added.map((node) => node.type)).toEqual([CanvasNodeType.Image, CanvasNodeType.Image, CanvasNodeType.Video]);
        expect(after.connections).toHaveLength(2);
        expect(added[1].position.x).toBeGreaterThan(added[0].position.x + added[0].width);
        expect(added[2].position.x).toBeGreaterThan(added[1].position.x + added[1].width);
        const result = verifyCanvasOperations(snapshot, after, ops);
        expect(result.ok).toBe(true);
        expect(result.connectionCount).toBe(2);
        expect(result.expectedConnectionCount).toBe(2);
        expect(result.overlapWarnings).toEqual([]);
        expect(canvasOperationPostconditionMessage(result)).toContain("实际新增 2 条");
    });

    it("rejects workflow-shaped text batches", () => {
        expect(looksLikeWorkflowRequest("创建一个工作流并连线")).toBe(true);
        expect(looksLikeWorkflowRequest("写一段角色介绍")).toBe(false);
    });

    it("infers useful prompts for semantic media stages when the model omits them", () => {
        const ops = buildCanvasWorkflowOps({
            title: "搞笑修仙小说流水线",
            nodes: [{ ref: "cards", kind: "character_cards", title: "角色拆分图片卡片" }],
        }, snapshot, config);
        const node = ops.find((op) => op.type === "add_node");
        expect(node?.metadata?.prompt).toContain("拆分主要角色");
    });

    it("supports per-node generation without running every media node", () => {
        const ops = buildCanvasWorkflowOps({
            nodes: [
                { ref: "cards", kind: "character_cards", title: "角色卡片", prompt: "生成角色卡片" },
                { ref: "views", kind: "character_three_view", title: "角色三视图", prompt: "生成三视图", runGeneration: true },
                { ref: "video", kind: "storyboard_video", title: "分镜视频", prompt: "生成分镜视频" },
            ],
        }, snapshot, config);
        expect(ops.filter((op) => op.type === "run_generation")).toHaveLength(1);
        expect(ops.find((op) => op.type === "run_generation")?.nodeId).toBe(ops[1].id);
    });

    it("can connect a new workflow node to an existing canvas resource", () => {
        const existing: CanvasSnapshot = {
            ...snapshot,
            nodes: [{ id: "asset-1", type: CanvasNodeType.Image, title: "角色原画", position: { x: 0, y: 0 }, width: 560, height: 380, metadata: { status: "success", storageKey: "resource:character-1" } }],
        };
        const ops = buildCanvasWorkflowOps({
            nodes: [{ ref: "views", kind: "character_three_view", title: "角色三视图", prompt: "基于已有角色原画生成正面、侧面、背面三视图", referenceNodeIds: ["asset-1"] }],
        }, existing, config);
        const after = applyCanvasOperations(existing, ops);
        expect(after.connections).toHaveLength(1);
        expect(after.connections[0]).toMatchObject({ fromNodeId: "asset-1", toNodeId: ops[0].id });
        expect(after.nodes[1]?.metadata?.referenceNodeIds).toEqual(["asset-1"]);
    });
});
