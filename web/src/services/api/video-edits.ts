import { http } from "@/services/api/request";
import { desktopMediaPath, ownedResourceIdFromMediaRef, resourceStorageKey } from "@/services/api/resources";
import type { VideoCropRect, VideoRegionEdit } from "@/lib/canvas/video-crop-geometry";
import type { CapturedUserScope } from "@/lib/user-scope-guard";

type Source = { storageKey?: string; content?: string };
export type VideoEdit =
    | { operation: "trim"; startMs: number; endMs: number }
    | { operation: "crop"; crop: VideoCropRect }
    | (VideoRegionEdit & { sourceWidth: number; sourceHeight: number })
    | { operation: "frames"; timesMs: number[] }
    | { operation: "separate" };

type FileInfo = {
    id: string;
    kind: "image" | "video" | "audio";
    mimeType: string;
    size: number;
    width: number;
    height: number;
    durationMs: number;
    hasAudio: boolean;
    timeMs: number;
};

export function nativeVideoResourceId(source?: Source) {
    if (typeof window === "undefined" || window.location?.origin !== "http://mygo.localhost" || !window.go?.main?.DesktopApp?.RuntimeConfig) return "";
    return ownedResourceIdFromMediaRef(source?.storageKey, source?.content);
}

export function nativeVideoPreview(source?: Source) {
    const id = nativeVideoResourceId(source);
    return id ? desktopMediaPath(id) + "?variant=playback" : "";
}

export async function editLocalVideo(resourceId: string, edit: VideoEdit, signal: AbortSignal, expectedScope: CapturedUserScope) {
    const { outputs } = await http.post<{ outputs: FileInfo[] }>("/video-edits", { resourceId, ...edit }, {
        signal, expectedScope, timeout: 1800000,
    });
    signal.throwIfAborted();
    const times = edit.operation === "frames" ? [...new Set(edit.timesMs)].sort((a, b) => a - b) : [];
    const validCount = edit.operation === "frames" ? outputs?.length === times.length : edit.operation === "separate" ? outputs?.length >= 2 : outputs?.length === 1;
    if (!outputs?.length || !validCount || outputs.some((item, index) =>
        !item.id || item.id === resourceId || item.size <= 0 || item.kind !== (edit.operation === "frames" ? "image" : index === 0 ? "video" : "audio") ||
        !item.mimeType?.startsWith(item.kind + "/") || (item.kind !== "audio" && !(item.width > 0 && item.height > 0)) ||
        (item.kind === "image" ? item.timeMs !== times[index] : !(item.durationMs > 0)) ||
        ("regions" in edit && (item.width !== edit.sourceWidth || item.height !== edit.sourceHeight)) ||
        (edit.operation === "separate" && item.hasAudio !== (index > 0)))) {
        throw new Error("本机视频处理结果不完整，请重试");
    }
    return outputs.map((file) => ({
        storageKey: resourceStorageKey(file.id), url: desktopMediaPath(file.id), width: file.width, height: file.height,
        mimeType: file.mimeType, bytes: file.size, durationMs: file.durationMs, hasAudio: file.hasAudio, timeMs: file.timeMs,
    }));
}
