import type { CanvasGenerationBatch, CanvasGenerationBatchStatus } from "@/types/canvas";

const TASK_CAPACITY_MESSAGE = /同时排队或运行的任务(?:最多 \d+ 个|已达到上限)/;

export function batchLimitKey(userId?: string) {
    return `task-center-batch-limit.${userId ?? "anon"}`;
}

export function canvasBatchLimit(userId: string | undefined, ceiling: number) {
    try {
        const value = Number(window.localStorage.getItem(batchLimitKey(userId)));
        if (Number.isInteger(value) && value > 0) return Math.min(ceiling, value);
    } catch {
        // Storage can be unavailable in the embedded browser.
    }
    return ceiling;
}

export function isGenerationTaskCapacityError(error: unknown) {
    return error instanceof Error && TASK_CAPACITY_MESSAGE.test(error.message);
}

export function isGenerationSubmissionUncertainError(error: unknown) {
    const message = error instanceof Error ? error.message : String(error || "");
    return /(?:^|\D)524(?:\D|$)|提交状态不确定|可能仍在服务端执行/i.test(message);
}

export function generationBatchStatus(batch: CanvasGenerationBatch): CanvasGenerationBatchStatus {
    const statuses = batch.items.map((item) => item.status);
    if (statuses.length > 0 && statuses.every((status) => status === "succeeded")) return "completed";
    if (statuses.some((status) => status === "waiting" || status === "submitting" || status === "queued" || status === "running")) {
        return statuses.some((status) => status !== "waiting") ? "running" : "queued";
    }
    if (statuses.some((status) => status === "failed")) return "partial_failed";
    return "cancelled";
}
