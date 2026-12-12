import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";

import { useCanvasStore } from "@/stores/canvas/use-canvas-store";
import { useUserStore } from "@/stores/use-user-store";
import { listWorkspaceCanvasProjectsPage, type CanvasLibrarySummary } from "@/services/api/workspace-data";
import { isLocalWorkspaceMode } from "@/services/workspace-mode";
import { loadCanvasPage } from "@/lib/workspace-route-modules";
import { getActiveUserScopeEpoch, subscribeUserScope } from "@/lib/user-scope";
import { listCanvasWorkspaceProjectRoots, previewNodesForWorkspaceProject } from "@/lib/canvas/canvas-workspace-project";
import { HomeDashboard } from "./home-dashboard";
import "./home-dashboard.css";

export default function HomePage() {
    const epoch = useSyncExternalStore(subscribeUserScope, getActiveUserScopeEpoch, getActiveUserScopeEpoch);
    const userId = useUserStore((state) => state.user?.id);
    const storageMode = useUserStore((state) => state.storageMode);
    const sessionHydrated = useUserStore((state) => state.hydrated);
    const localProjects = useCanvasStore((state) => state.projects);
    const localHydrated = useCanvasStore((state) => state.hydrated);
    const localMode = isLocalWorkspaceMode() || storageMode === "local";
    useEffect(() => {
        if (!localMode) return;
        // Warm the project library after Home mounts. A failed prefetch can retry on navigation.
        void loadCanvasPage().catch(() => undefined);
    }, [localMode]);
    const query = useQuery({
        queryKey: ["beeftv-home-canvases", userId],
        queryFn: () => listWorkspaceCanvasProjectsPage({ page: 1, pageSize: 4, sort: "updated" }),
        enabled: !localMode && Boolean(userId) && sessionHydrated,
    });
    const localSummaries = useMemo<CanvasLibrarySummary[]>(() => listCanvasWorkspaceProjectRoots(localProjects)
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
        .slice(0, 4)
        .map((project) => ({
            ...project,
            nodeCount: project.nodes.length,
            previewNodes: previewNodesForWorkspaceProject(localProjects, project.id),
        })), [localProjects]);
    const projects = localMode ? localSummaries : query.data?.projects || [];

    return <HomeDashboard key={epoch} starterReady={localHydrated && (localMode || (sessionHydrated && query.isSuccess))}
        projects={projects} loading={!sessionHydrated || !localHydrated || (!localMode && Boolean(userId) && query.isPending)}
        error={!localMode && query.isError} onRetry={() => void query.refetch()} />;
}
