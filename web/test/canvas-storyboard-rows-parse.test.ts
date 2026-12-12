import { describe, expect, test } from "bun:test";

import { storyboardRowsFromTask } from "../src/lib/canvas/canvas-project-domain";
import type { GenerationTask } from "../src/services/api/task-center";

function storyboardTask(resultJson: string): GenerationTask {
    return { id: "task-1", status: "succeeded", resultJson } as GenerationTask;
}

// 后端 canvas_text 任务统一落 {mode, reasoning, text} 包装，模型输出正文嵌在 text 里；
// 分镜解析必须穿透包装取内层 {title, rows}，同时兼容模板路径直接落顶层的结构。
describe("storyboardRowsFromTask", () => {
    test("从 {mode, reasoning, text} 包装的 text 内层解析分镜行", () => {
        const payload = { title: "桃源三结义", rows: [
            { shotNumber: 1, durationSeconds: 8, plotDescription: "朝堂开篇", dialogue: "", characters: ["刘备"], mustHave: ["列队"], optionalDetails: [] },
            { shotNumber: 2, durationSeconds: 10, plotDescription: "告示墙前叹气", dialogue: "唉……", characters: ["刘备", "关羽"] },
        ] };
        const task = storyboardTask(JSON.stringify({ mode: "text", reasoning: "思考过程", text: JSON.stringify(payload) }));
        const result = storyboardRowsFromTask(task);
        expect(result.title).toBe("桃源三结义");
        expect(result.rows).toHaveLength(2);
        expect(result.rows[0].shotNumber).toBe(1);
        expect(result.rows[0].status).toBe("idle");
        expect(result.rows[0].characters).toEqual([{ characterName: "刘备" }]);
        expect(result.rows[1].characters.map(item => item.characterName)).toEqual(["刘备", "关羽"]);
    });

    test("text 内层被 ```json 代码块包裹时仍可解析", () => {
        const payload = { title: "章节", rows: [{ shotNumber: 1, durationSeconds: 6, plotDescription: "单镜头" }] };
        const wrappedText = "```json\n" + JSON.stringify(payload) + "\n```";
        const task = storyboardTask(JSON.stringify({ mode: "text", text: wrappedText }));
        expect(storyboardRowsFromTask(task).rows).toHaveLength(1);
    });

    test("text 内层混入解释文字时按首尾大括号截取解析", () => {
        const payload = { title: "章节", rows: [{ shotNumber: 1, durationSeconds: 6, plotDescription: "单镜头" }] };
        const noisyText = "以下是分镜表：\n" + JSON.stringify(payload) + "\n如需调整请告知。";
        const task = storyboardTask(JSON.stringify({ mode: "text", text: noisyText }));
        expect(storyboardRowsFromTask(task).rows).toHaveLength(1);
    });

    test("兼容顶层直接落 {title, rows} 的结构", () => {
        const task = storyboardTask(JSON.stringify({ title: "章节", rows: [{ shotNumber: 1, durationSeconds: 6, plotDescription: "单镜头" }] }));
        expect(storyboardRowsFromTask(task).rows).toHaveLength(1);
    });

    test("text 内层不是 JSON 时抛出缺行错误", () => {
        // 无契约时期模型返回 Markdown 表格的真实场景。
        const task = storyboardTask(JSON.stringify({ mode: "text", text: "| 7-41 | 全景/拉远 | 桃园结义 |" }));
        expect(() => storyboardRowsFromTask(task)).toThrow("分镜任务没有返回镜头行");
    });

    test("rows 为空数组时抛出缺行错误", () => {
        const task = storyboardTask(JSON.stringify({ mode: "text", text: JSON.stringify({ title: "空", rows: [] }) }));
        expect(() => storyboardRowsFromTask(task)).toThrow("分镜任务没有返回镜头行");
    });

    test("模板 shots 与章节 rows 使用相同的编辑字段，角色只能关联到本次工程", () => {
        const context = {
            characters: [{ name: "林夏", assetId: "a1", versionId: "v3" }],
            assets: [{ id: "train" }], count: 1, duration: 5,
        };
        const common = { durationSeconds: 5, dialogue: "等一等", camera: "跟拍" };
        const refs = [{ nodeId: "train", role: "environment", priority: 75 }];
        const shots = [{ ...common, description: "上车", visualPrompt: "站台", videoPrompt: "跟到车门",
            characterIds: ["a1", "路人"], assetRefs: refs }];
        const rows = [{ ...common, shotNumber: 1, plotDescription: "上车", imageGenerationPrompt: "站台",
            videoMotionPrompt: "跟到车门", characters: ["林夏", "路人"], assetBindings: refs,
            imageNodeId: "other", videoNodeId: "foreign", status: "success", errorDetails: "stale" }];
        const first = storyboardRowsFromTask(storyboardTask(JSON.stringify({ text: JSON.stringify({ shots }) })), context).rows[0];
        const second = storyboardRowsFromTask(storyboardTask(JSON.stringify({ rows })), context).rows[0];
        expect(first.characters).toEqual([{ characterName: "林夏", characterAssetId: "a1", characterVersionId: "v3" }, { characterName: "路人" }]);
        expect(first.assetBindings).toEqual(refs);
        expect(first.imageGenerationPrompt).toBe("站台");
        expect(first.videoMotionPrompt).toBe("跟到车门");
        expect({ ...first, id: "" }).toEqual({ ...second, id: "" });
        expect(second.status).toBe("idle");
        expect(second.videoNodeId).toBeUndefined();
    });

    test("任何一个镜头缺失关键字段、越界或引用不可用时拒绝整份分镜", () => {
        const first = { shotNumber: 1, durationSeconds: 6, plotDescription: "候车" };
        const next = { shotNumber: 2, durationSeconds: 6, plotDescription: "上车" };
        for (const bad of [null, {}, first, { ...next, durationSeconds: undefined }, { ...next, plotDescription: "  " },
            { ...next, durationSeconds: 61 }, { ...next, durationSeconds: "5" }, { ...next, shotNumber: 4 },
            { ...next, characters: [null] }, { ...next, characters: [{ characterName: "甲", characterAssetId: "invalid" }] },
            { ...next, assetBindings: [{ nodeId: "outside", role: "character", priority: 5 }] },
            { ...next, camera: {} }, { ...next, optionalDetails: "错误格式" }]) {
            expect(() => storyboardRowsFromTask(storyboardTask(JSON.stringify({ rows: [first, bad] })))).toThrow("第 2 镜");
        }
        const task = storyboardTask(JSON.stringify({ rows: [first] }));
        expect(() => storyboardRowsFromTask({ ...task, status: "failed" })).toThrow("保留原有镜头");
        expect(() => storyboardRowsFromTask(task, { count: 3, assets: [], characters: [] })).toThrow("数量");
        expect(() => storyboardRowsFromTask(task, { duration: 5, assets: [], characters: [] })).toThrow("时长");
        expect(() => storyboardRowsFromTask(storyboardTask("{broken"))).toThrow("无法解析");
    });

    test("同名角色没有可靠 ID 时不猜版本", () => {
        const rows = [{ shotNumber: 1, durationSeconds: 6, plotDescription: "站台", characters: ["青年"] }];
        const characters = ["a", "b"].map(assetId => ({ name: "青年", assetId, versionId: "version-" + assetId }));
        const result = storyboardRowsFromTask(storyboardTask(JSON.stringify({ rows })), { characters, assets: [] });
        expect(result.rows[0].characters).toEqual([{ characterName: "青年" }]);
    });
});
