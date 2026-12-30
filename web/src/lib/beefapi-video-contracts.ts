import contracts from "../../../backend/internal/providerpreset/video_contracts.json";
import type { AiConfig } from "@/stores/use-config-store";
import { isVideoResolutionMatch } from "./video-generation-options";

type VideoContract = {
    happyWan?: boolean;
    models: string[];
    allowSuffix: boolean;
    protocol: string;
    inlineMedia: boolean;
    // An omitted kind keeps the model's existing capability limit, matching Go.
    maxReferences?: Partial<Record<"image" | "video" | "audio", number>>;
    operations?: string[];
    resolutions?: string[];
    referenceResolution?: string;
    ratios?: string[];
    duration?: { min: number; max: number; default: number };
    maxImageDuration?: number;
    generateAudio?: boolean;
};

export function isBeefAPIEndpoint(baseUrl: string): boolean {
    try {
        const url = new URL(baseUrl.trim());
        return url.protocol === "https:" && url.hostname === "qianxunjuhe.com" && !url.username && !url.password && (!url.port || url.port === "443");
    } catch { return false; }
}

export function beefAPIVideoContract(model: string): VideoContract | undefined {
    const name = model.trim().toLowerCase();
    return contracts.find((contract) => contract.models.some((prefix) => name === prefix || (contract.allowSuffix && name.startsWith(`${prefix}-`))));
}

export function hostedHappyWan(request: { baseUrl: string; model: string }) {
    return isBeefAPIEndpoint(request.baseUrl) && beefAPIVideoContract(request.model)?.happyWan === true;
}

// Keep the visible settings and the persisted task in sync when switching
// resolution or reference mode. Retain the user's inactive choices locally.
export function happyWanVideoOptions(config: AiConfig) {
    const fourK = isVideoResolutionMatch(config.vquality, "4k");
    const referenceType = config.videoReferenceTaskType || "auto";
    const fixedRatio = referenceType === "edit" || referenceType === "extend";
    return {
        size: fixedRatio || (!fourK && ["uhd", "dci"].includes(config.size)) ? "adaptive" : config.size,
        videoReferenceTaskType: referenceType,
        videoReturnLastFrame: config.videoReturnLastFrame || "false",
        videoSmartDuration: referenceType === "edit" ? "true" : config.videoSmartDuration || "false",
        videoDynamicRange: fourK ? config.videoDynamicRange || "sdr" : "sdr",
        videoOutputFormat: fourK ? "mp4" : config.videoOutputFormat || "mp4",
    };
}
