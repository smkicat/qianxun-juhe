import { http } from "@/services/api/request";
import type { CapturedUserScope } from "@/lib/user-scope-guard";

export type ShotAnalysis = {
    revision: string;
    durationMs: number;
    cutsMs: number[];
};

export type VideoShot = {
    startMs: number;
    endMs: number;
    width: number;
    height: number;
    hasAudio: boolean;
    videoId: string;
    videoBytes: number;
    frameId: string;
    frameBytes: number;
};

export function analyzeVideoShots(resourceId: string, threshold: number, signal: AbortSignal, expectedScope: CapturedUserScope) {
    return http.post<ShotAnalysis>("/video-shots/analyze", { resourceId, threshold }, { signal, expectedScope, timeout: 1800000 });
}

export async function extractVideoShots(resourceId: string, analysis: ShotAnalysis, label: string, signal: AbortSignal, expectedScope: CapturedUserScope) {
    const { revision, cutsMs } = analysis;
    const result = await http.post<ShotAnalysis & { shots: VideoShot[] }>("/video-shots/extract",
        { resourceId, revision, cutsMs, label }, { signal, expectedScope, timeout: 1800000 });
    const ends = [...cutsMs, analysis.durationMs];
    if (result.revision !== revision || result.shots?.length !== ends.length ||
        result.shots.some((shot, i) => !shot.videoId || !shot.frameId || shot.startMs !== (cutsMs[i - 1] ?? 0) || shot.endMs !== ends[i])) {
        throw new Error("拆镜结果不完整，请重新检测");
    }
    return result.shots;
}
