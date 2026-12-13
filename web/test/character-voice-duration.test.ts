import { expect, spyOn, test } from "bun:test";
import { hydrateNodeGenerationContext, type NodeGenerationContext } from "../src/components/canvas/canvas-node-generation";
import * as projects from "../src/services/api/projects";
import * as resources from "../src/services/api/resources";
import { modelCapabilityConfigFor } from "../src/lib/model-capabilities";
import { assertVideoCapability } from "../src/services/api/video-validation";
import * as imageStorage from "../src/services/image-storage";
import { h3ResolvedReferenceOrder } from "../src/lib/h3-video";
import { characterSpeechSettings } from "../src/lib/audio-generation";

test("角色配音只朗读台词，保留表演指令且不使用视频样本或替换音色", async () => {
    const profile = { voiceKey: "nova", sampleResourceId: "" };
    const character = spyOn(projects, "getProjectCharacter").mockResolvedValue({
        asset: { id: "a", title: "旁白" },
        character: { versionId: "v", definition: { appearance: "穿灰色外套" }, representations: [{ resourceId: "photo", role: "front" }], voice: { profile, instructions: "轻声" } },
    } as Awaited<ReturnType<typeof projects.getProjectCharacter>>);
    const context: NodeGenerationContext = {
        prompt: "天亮了。", characterReferences: [{ assetId: "a", nodeId: "n" }], referenceImages: [], referenceVideos: [], referenceAudios: [],
        resolvedCharacterVersions: [], resolvedCharacterVoices: [], textCount: 1, imageCount: 0, videoCount: 0, audioCount: 0,
    };
    try {
        const spoken = await hydrateNodeGenerationContext(context, "canvas", "project", "audio");
        expect(spoken.prompt).toBe("天亮了。");
        expect(spoken.referenceImages).toEqual([]);
        const voice = spoken.resolvedCharacterVoices[0];
        expect(characterSpeechSettings("gpt-4o-mini-tts", voice, "慢读")).toEqual({ audioVoice: "nova", audioInstructions: "轻声；慢读" });
        expect(() => characterSpeechSettings("minimax-speech-2.8-hd", voice, "")).toThrow("音色");
        profile.sampleResourceId = "audio-id";
        await expect(hydrateNodeGenerationContext(context, "canvas", "project", "audio")).rejects.toThrow("视频声音样本");
    } finally {
        character.mockRestore();
    }
});

test("stored character voice keeps duration through canvas hydration and preflight", async () => {
    const character = spyOn(projects, "getProjectCharacter").mockResolvedValue({
        asset: { id: "character-1", title: "爸爸" },
        character: { versionId: "version-1", definition: {}, representations: [], voice: { profile: { sampleResourceId: "voice-1" }, instructions: "" } },
    } as Awaited<ReturnType<typeof projects.getProjectCharacter>>);
    const resource = spyOn(resources, "getResource").mockResolvedValue({ id: "voice-1", mimeType: "audio/mpeg", objectKey: "voice.mp3", durationMs: 2500, size: 1234 } as resources.RemoteResource);
    try {
        const context: NodeGenerationContext = {
            prompt: "test",
            referenceImages: [],
            referenceVideos: [],
            referenceAudios: [],
            characterReferences: [{ nodeId: "character-node", assetId: "character-1" }],
            resolvedCharacterVersions: [],
            resolvedCharacterVoices: [],
            textCount: 1,
            imageCount: 0,
            videoCount: 0,
            audioCount: 0,
        };
        const hydrated = await hydrateNodeGenerationContext(context, "canvas-1", "project-1", "video", true);
        expect(hydrated.referenceAudios[0]?.durationMs).toBe(2500);
        expect(hydrated.referenceAudios[0]?.bytes).toBe(1234);
        const model = "seedance-2.5";
        const profile = modelCapabilityConfigFor({ channels: [{ id: "beef", models: [model], modelProfiles: [{ model, protocol: "newapi-channel-2" }] }] }, `beef::${model}`).video!;
        expect(() => assertVideoCapability(profile, [], [], hydrated.referenceAudios, "5")).not.toThrow();
    } finally {
        character.mockRestore();
        resource.mockRestore();
    }
});

test("character images and voice retain the source card for H3 ordering", async () => {
    const character = spyOn(projects, "getProjectCharacter").mockResolvedValue({
        asset: { id: "character-1", title: "爸爸" },
        character: { versionId: "version-1", definition: {}, representations: [{ resourceId: "front", role: "front" }, { resourceId: "side", role: "side" }], voice: { profile: { sampleResourceId: "voice-1" }, instructions: "" } },
    } as Awaited<ReturnType<typeof projects.getProjectCharacter>>);
    const resource = spyOn(resources, "getResource").mockResolvedValue({ id: "voice-1", mimeType: "audio/mpeg", objectKey: "voice.mp3", durationMs: 2500, size: 1234 } as resources.RemoteResource);
    const images = spyOn(imageStorage, "imageToDataUrl").mockResolvedValue("data:image/png;base64,fixture");
    try {
        const hydrated = await hydrateNodeGenerationContext({ prompt: "test", referenceImages: [], referenceVideos: [], referenceAudios: [], characterReferences: [{ nodeId: "character-node", assetId: "character-1" }], resolvedCharacterVersions: [], resolvedCharacterVoices: [], textCount: 1, imageCount: 0, videoCount: 0, audioCount: 0 }, "canvas-1", "project-1", "video", true);
        expect(hydrated.referenceImages).toHaveLength(2);
        expect(hydrated.referenceImages.every((image) => image.sourceNodeId === "character-node")).toBe(true);
        expect(hydrated.referenceAudios[0]?.sourceNodeId).toBe("character-node");
        expect(h3ResolvedReferenceOrder(["character-node"], [...hydrated.referenceImages, ...hydrated.referenceAudios])).toEqual(["character-reference-1", "character-reference-2", "character-voice-character-1"]);
    } finally {
        character.mockRestore();
        resource.mockRestore();
        images.mockRestore();
    }
});
