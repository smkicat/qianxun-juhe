import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { getProjectActivity } from "@/services/api/projects";
import { useUserStore } from "@/stores/use-user-store";

type ProjectGroup = { root: { id: string }; canvases: { id: string; projectId?: string }[] };

export function useProjectActivity(groups: ProjectGroup[], enabled: boolean) {
    const userId = useUserStore((state) => state.user?.id);
    const activityQuery = useQuery({
        queryKey: ["project-activity", userId],
        queryFn: ({ signal }) => getProjectActivity(signal),
        enabled: enabled && groups.length > 0,
        staleTime: 12_000,
        refetchInterval: 15_000,
        retry: false,
    });
    const activityByRoot = useMemo(() => {
        const activity = activityQuery.data;
        const result = new Map<string, { running: number; pending: number }>();
        if (!activity?.activeTasks || !activity.pendingAssets || activityQuery.isError) return result;
        for (const { root, canvases } of groups) {
            const owners = new Set<string>();
            for (const canvas of canvases) {
                owners.add(canvas.id);
                if (canvas.projectId) owners.add(canvas.projectId);
            }
            let running = 0, pending = 0;
            for (const id of owners) {
                if (Object.hasOwn(activity.activeTasks, id)) running += activity.activeTasks[id];
                if (Object.hasOwn(activity.pendingAssets, id)) pending += activity.pendingAssets[id];
            }
            result.set(root.id, { running, pending });
        }
        return result;
    }, [activityQuery.data, activityQuery.isError, groups]);
    return { activityQuery, activityByRoot };
}
