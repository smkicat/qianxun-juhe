// 从画布节点构建时间线数据：视频/音频节点自动入轨，字幕条目转成字幕片段。
// 构建是单向快照：时间线保存后用户可自由拖拽，重新构建不覆盖已有时间线。

import type { CanvasNodeData } from "@/types/canvas";
import type { SrtEntry, TimelineClip, TimelineProject } from "@/types/timeline";
import { DEFAULT_AUDIO_TRACK_ID, DEFAULT_SUBTITLE_TRACK_ID, DEFAULT_VIDEO_TRACK_ID, createDefaultTracks } from "./timeline-tracks";
import { getTimelineVisualEndMs } from "./timeline-view";

function nodeDurationMs(node: CanvasNodeData, fallbackMs = 4_000): number {
    const durationMs = node.metadata?.durationMs;
    return durationMs && durationMs > 0 ? Math.round(durationMs) : fallbackMs;
}

/**
 * 从画布节点生成时间线片段。
 * - 视频节点 → 视频轨片段（顺序排布，首尾相接）；
 * - 音频节点 → 音频轨片段（顺序排布）；
 * - 视频节点的字幕条目 → 字幕轨片段（相对该视频片段起点偏移）。
 */
export function buildTimelineFromNodes(nodes: CanvasNodeData[]): TimelineProject {
    const videoNodes = nodes.filter((node) => node.type === "video" && Boolean(node.metadata?.content || node.metadata?.storageKey));
    const audioNodes = nodes.filter((node) => node.type === "audio" && Boolean(node.metadata?.content || node.metadata?.storageKey));
    const clips: TimelineClip[] = [];

    let videoCursorMs = 0;
    for (const node of videoNodes) {
        const durationMs = nodeDurationMs(node);
        const video: TimelineClip = {
            id: `clip-${node.id}`,
            kind: "video",
            nodeId: node.id,
            trackId: DEFAULT_VIDEO_TRACK_ID,
            startMs: videoCursorMs,
            durationMs,
            title: node.title || "视频片段",
            sourceStartMs: 0,
            sourceDurationMs: durationMs,
        };
        clips.push(video, ...subtitlesForVideoClip(video, node.metadata?.subtitleEntries ?? []));
        videoCursorMs += durationMs;
    }

    let audioCursorMs = 0;
    for (const node of audioNodes) {
        const durationMs = nodeDurationMs(node);
        clips.push({
            id: `clip-${node.id}`,
            kind: "audio",
            nodeId: node.id,
            trackId: DEFAULT_AUDIO_TRACK_ID,
            startMs: audioCursorMs,
            durationMs,
            title: node.title || "音频片段",
            sourceStartMs: 0,
            sourceDurationMs: durationMs,
            volume: 1,
            fadeInMs: 0,
            fadeOutMs: 0,
        });
        audioCursorMs += durationMs;
    }

    return {
        version: 2,
        tracks: createDefaultTracks(),
        clips,
        durationMs: getTimelineVisualEndMs(clips),
        updatedAt: new Date().toISOString(),
    };
}

/** 判断某个节点是否已经出现在时间线中（按 nodeId 去重）。 */
export function isNodeInTimeline(nodeId: string, timeline: TimelineProject | null | undefined): boolean {
    return Boolean(timeline?.clips.some((clip) => clip.nodeId === nodeId));
}

/** Project source captions onto every retained section, including repeated uses of the same file. */
export function subtitlesForVideoClip(video: TimelineClip, entries: SrtEntry[]): TimelineClip[] {
    const sourceStart = video.sourceStartMs ?? 0;
    const sourceEnd = sourceStart + video.durationMs;
    return entries.flatMap((entry, index) => {
        const start = Math.max(sourceStart, entry.startMs);
        const end = Math.min(sourceEnd, entry.endMs);
        const text = entry.text?.trim();
        if (!text || end <= start) return [];
        return [{
            id: `sub-${video.id}-${index}`,
            kind: "subtitle" as const,
            nodeId: video.nodeId,
            trackId: DEFAULT_SUBTITLE_TRACK_ID,
            startMs: video.startMs + start - sourceStart,
            durationMs: end - start,
            title: text,
            text,
            sourceStartMs: start,
            sourceDurationMs: end - start,
            subtitleEntryIndex: entry.index,
        }];
    });
}

/** A deliberate edit in the node subtitle editor replaces the corresponding cut captions. */
export function syncNodeSubtitlesToTimeline(timeline: TimelineProject, nodeId: string, entries: SrtEntry[]): TimelineProject {
    const videos = timeline.clips.filter((clip) => clip.nodeId === nodeId && clip.kind === "video");
    if (!videos.length && !timeline.clips.some((clip) => clip.nodeId === nodeId && clip.kind === "subtitle")) return timeline;
    const clips = timeline.clips.filter((clip) => clip.nodeId !== nodeId || clip.kind !== "subtitle");
    for (const video of videos) clips.push(...subtitlesForVideoClip(video, entries));
    return {
        ...timeline, clips, durationMs: getTimelineVisualEndMs(clips),
        subtitleSourceIds: [...new Set([...(timeline.subtitleSourceIds ?? []), nodeId])],
        updatedAt: new Date().toISOString(),
    };
}

/** Reopening a saved cut must never replace edited captions with the original transcript. */
export function syncTimelineSubtitleClips(timeline: TimelineProject, nodes: CanvasNodeData[]): TimelineProject {
    const initialized = new Set(timeline.subtitleSourceIds);
    for (const clip of timeline.clips) if (clip.kind === "subtitle") initialized.add(clip.nodeId);
    const byId = new Map(nodes.map((item) => [item.id, item]));
    const missing = timeline.clips.flatMap((clip) => {
        if (clip.kind !== "video" || initialized.has(clip.nodeId)) return [];
        return subtitlesForVideoClip(clip, byId.get(clip.nodeId)?.metadata?.subtitleEntries ?? []);
    });
    if (!missing.length) return timeline;
    const clips = [...timeline.clips, ...missing];
    return { ...timeline, clips, durationMs: getTimelineVisualEndMs(clips) };
}
