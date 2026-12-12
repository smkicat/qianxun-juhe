import { createStoryboardRow } from "@/lib/canvas/canvas-project-domain";
import { canvasNodeMentionToken } from "@/lib/canvas/canvas-resource-references";
import { createShortDramaPipeline } from "@/lib/canvas/canvas-short-drama";
import { canvasStarters, directingStyles, type StarterInput } from "@/lib/canvas/canvas-starters";
import { storyboardNodeHeight } from "@/lib/canvas/canvas-storyboard-layout";
import { createStyleProfileSnapshot, serializeStyleProfile } from "@/lib/canvas/style-profile";
import { assertUserScope, type CapturedUserScope } from "@/lib/user-scope-guard";
import { readAssistantInputDraft, saveAssistantInputDraft } from "@/services/assistant-attachments";
import { beginLocalCanvasProject, openLocalCanvasProject, openLocalCanvasProjectFromBackend, syncLocalCanvasProjectToBackend } from "@/services/local-workspace-repository";

export function buildStarterCanvas({ idea, template, style }: StarterInput) {
    const plan = canvasStarters.find(item => item.value === template);
    const look = directingStyles.find(item => item.value === style);
    const subject = idea.trim() || plan?.example;
    if (!plan || !look || !subject || subject.length > 4000) throw new Error("请检查创意内容与模板");
    const heading = Array.from(subject.split(/\r?\n/)[0]).slice(0, 26).join("");
    const title = plan.value === "idea" ? heading : `${plan.label} · ${heading}`;
    const { nodes, connections } = createShortDramaPipeline({ x: 0, y: 0 });
    const [styleNode, brief, board] = nodes;
    const profile = createStyleProfileSnapshot({
        presetId: `starter-${look.value}`, title: look.label, description: look.label, tags: [look.label],
        prompt: look.direction || "以创意原文为准，保持各镜头中人物外观、空间关系和光线方向一致。",
    });
    styleNode.title = `画风 · ${look.label}`;
    styleNode.metadata = {
        ...styleNode.metadata, status: "success", content: profile.prompt, prompt: profile.prompt,
        stylePresetId: profile.presetId, styleProfileJson: serializeStyleProfile(profile), workflowDescription: look.label,
    };
    brief.metadata = { ...brief.metadata, content: subject, workflowTitle: plan.label };
    brief.title = `创意原文 · ${plan.label}`;
    const rows = plan.shots.map(([durationSeconds, intent, action], index) => createStoryboardRow(index + 1, {
        durationSeconds, narrativeIntent: intent, plotDescription: action,
        lightingAndAtmosphere: look.direction,
        videoMotionPrompt: [intent + "。" + action, look.direction].filter(Boolean).join(" "),
    }));
    board.metadata = {
        ...board.metadata, workflowTitle: plan.label, workflowDescription: look.label,
        composerContent: `根据 ${canvasNodeMentionToken(brief.id)} 和 ${canvasNodeMentionToken(styleNode.id)}，按「${plan.label}」写出 ${rows.length} 镜分镜。\n${rows.map(row => `${row.shotNumber}. ${row.narrativeIntent}（${row.durationSeconds} 秒）`).join("；")}`,
        storyboard: {
            rows, visibleColumns: ["shotNumber", "durationSeconds", "videoMotionPrompt", "dialogue", "assets"],
            referenceNodeIds: [styleNode.id, brief.id],
        },
    };
    board.title = `${plan.label}分镜 · ${look.label}`;
    board.height = storyboardNodeHeight(rows.length);
    board.position.y = -board.height / 2;
    const draft = `请根据 ${canvasNodeMentionToken(brief.id)} 和 ${canvasNodeMentionToken(styleNode.id)}，完善 ${canvasNodeMentionToken(board.id)} 的逐镜画面和对白。先给我修改建议，不要直接生成素材。`;
    return { title, content: { nodes, connections }, draft };
}

export function beginStarterProject(input: StarterInput, owner: CapturedUserScope) {
    const { title, content, draft } = buildStarterCanvas(input);
    assertUserScope(owner);
    const { id, saved } = beginLocalCanvasProject(title, undefined, content);
    return { id, draft, owner, saved };
}

export async function finishStarterProject(project: ReturnType<typeof beginStarterProject>, retry: boolean) {
    const { id, owner, draft } = project;
    assertUserScope(owner);
    if (retry) {
        if (!openLocalCanvasProject(id)) throw new Error("项目已移除");
        // A lost response can leave a successful initial PUT without a local revision.
        // Reconcile it first so retrying does not overwrite or duplicate that project.
        await openLocalCanvasProjectFromBackend(id, owner);
        assertUserScope(owner);
        await syncLocalCanvasProjectToBackend(id, owner);
    } else {
        await project.saved;
    }
    assertUserScope(owner);
    if (!openLocalCanvasProject(id)) throw new Error("项目已移除");
    const existing = await readAssistantInputDraft(id, owner);
    if (existing === null) await saveAssistantInputDraft(id, { text: draft, attachments: [], skills: [] }, owner);
    assertUserScope(owner);
    return id;
}
