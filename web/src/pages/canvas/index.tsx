import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ChangeEvent } from "react";
import { getCanvasHydrationHealth,subscribeCanvasHydrationHealth } from "@/services/canvas-hydration-health";
import { useNavigate, useSearchParams } from "react-router";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { Alert, App, Button, Dropdown, Input, Modal } from "antd";
import { Select } from "@/components/ui/base/select";
import { Download, FolderPlus, Image as ImageIcon, MoreHorizontal, Pencil, Plus, Trash2, Upload } from "lucide-react";

import { CollectionGrid, PageHeader, WorkspacePage } from "@/components/layout/workspace-page";
import { ExpandableSearch } from "@/components/layout/expandable-search";
import { WorkspaceLoadingState, WorkspaceState } from "@/components/layout/workspace-state";

import { CanvasFolderCard } from "@/components/canvas/canvas-folder-card";
import { CanvasDeleteConfirmation } from "@/components/canvas/canvas-delete-confirmation";
import { RecycleBinDialog } from "@/components/canvas/recycle-bin-dialog";
import { LibraryCardShell } from "@/components/canvas/library-card-shell";
import { flushCanvasStorePersistence, useCanvasStore } from "@/stores/canvas/use-canvas-store";
import { useCanvasUiStore } from "@/stores/canvas/use-canvas-ui-store";
import { exportCanvasProjects } from "@/lib/canvas/canvas-export";
import { restoreCanvasArchive } from "@/lib/canvas/canvas-archive-restore";
import { createCanvasLibraryFolder, deleteCanvasLibraryFolder, hydrateCanvasLibraryFolders, persistCanvasFolderCover, renameCanvasLibraryFolder } from "@/lib/canvas/canvas-folder-storage";
import { reportOwnedMediaSave } from "@/services/desktop-media-save";
import { getDesktopAppBinding } from "@/services/desktop-runtime";
import { loadCanvasProjectForEditing, saveRemoteUserDataNow } from "@/services/local-workspace-sync";
import { isLocalWorkspaceMode } from "@/services/workspace-mode";
import { usesBrowserLocalResourceStore } from "@/services/workspace-resource-storage";
import { beginLocalCanvasProject, deleteLocalCanvasProjects, hydrateLocalCanvasProjectsFromBackend, setCanvasProjectArchived, syncLocalCanvasProjectToBackend } from "@/services/local-workspace-repository";
import { createWorkspaceCanvasProject } from "@/services/workspace-project-repository";
import { listWorkspaceCanvasProjectsPage, type CanvasLibrarySummary } from "@/services/api/workspace-data";
import { useUserStore } from "@/stores/use-user-store";
import { listProjects } from "@/services/api/projects";
import { useProjectActivity } from "@/hooks/use-project-activity";
import { loadCanvasProjectPage } from "@/lib/workspace-route-modules";
import { useSyncProgressStore } from "@/stores/use-sync-progress-store";
import { useAppearanceStore } from "@/stores/use-appearance-store";
import { cn } from "@/lib/utils";
import { captureUserScope, userScopeMatches, type CapturedUserScope } from "@/lib/user-scope-guard";
import { canvasIdsForWorkspaceProjects, canvasWorkspaceProjectId, groupCanvasWorkspaceProjects, listCanvasWorkspaceProjectCanvases, previewNodesForWorkspaceProject } from "@/lib/canvas/canvas-workspace-project";

const CanvasDeleteProjectsDialog = lazy(() => import("@/components/canvas/canvas-delete-projects-dialog").then((module) => ({ default: module.CanvasDeleteProjectsDialog })));

type LibraryFilter = "all" | "running" | "pending" | "archived";
type ArchiveAction = Pick<CanvasLibrarySummary, "id" | "title" | "revision"> & { archived: boolean; scope: CapturedUserScope };

export default function CanvasPage() {
    const canvasHealth = useSyncExternalStore(subscribeCanvasHydrationHealth,getCanvasHydrationHealth);
    const { message } = App.useApp();
    const openWindow = typeof window !== "undefined" && getDesktopAppBinding()?.OpenCanvasWindow;
    const brandName = useAppearanceStore((state) => state.appearance.brandName);
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const inputRef = useRef<HTMLInputElement>(null);
    const autoOpenRef = useRef(false);
    const [keyword, setKeyword] = useState("");
    const [sort, setSort] = useState<"updated" | "name" | "nodes">("updated");
    const [projectFilter, setProjectFilter] = useState("all");
    const [folderFilter, setFolderFilter] = useState("all");
    const [activityFilter, setActivityFilter] = useState<LibraryFilter>("all");
    const [archiveUndo, setArchiveUndo] = useState<ArchiveAction | null>(null);
    const filterByActivity = activityFilter === "running" || activityFilter === "pending";
    const archive = useMutation({
        mutationFn: ({ id, archived, revision, scope }: ArchiveAction) => setCanvasProjectArchived(id, archived, revision, scope),
        onSuccess: (project, { archived, scope }) => {
            if (!userScopeMatches(scope)) return;
            useCanvasUiStore.getState().removeSelectedProjectIds([project.id]);
            if (archived) {
                setArchiveUndo({ ...project, archived: false, scope });
                return;
            }
            setArchiveUndo((last) => last?.id === project.id ? null : last);
            setActivityFilter("all");
            setFolderFilter(project.folderId || "all");
            setKeyword("");
            message.success("项目已恢复到原位置");
        },
        onError: (error, { scope }) => {
            if (!userScopeMatches(scope)) return;
            message.error(error instanceof Error ? error.message : "项目归档状态更新失败");
        },
    });
    const [folderDialogOpen, setFolderDialogOpen] = useState(false);
    const [folderName, setFolderName] = useState("");
    const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
    const [deletingFolder, setDeletingFolder] = useState<{ id: string; name: string; scope: CapturedUserScope } | null>(null);
    const loadMoreRef = useRef<HTMLDivElement>(null);
    const [loadedProjectCount, setLoadedProjectCount] = useState(50);
    const [creationError, setCreationError] = useState(false);
    const hydrated = useCanvasStore((state) => state.hydrated);
    const localProjects = useCanvasStore((state) => state.projects);
    const folders = useCanvasStore((state) => state.folders);
    const moveProjectsToFolder = useCanvasStore((state) => state.moveProjectsToFolder);
    const userId = useUserStore((state) => state.user?.id);
    const shortDramaEnabled = useUserStore((state) => state.features.shortDramaEnabled);
    const sessionHydrated = useUserStore((state) => state.hydrated);
    // The sync layer is the source of truth: it also recognizes the synthetic
    // local identity, which protects the library from stale session state after
    // a desktop reload or HMR cycle.
    // The default 千寻聚合 build is local-only even when a stale/embedded browser
    // session still contains a logged-in user. Cloud project APIs are opt-in via
    // the explicit hosted build flag, never inferred from login state.
    const remoteMode = import.meta.env.VITE_CANVAS_LOCAL_MODE === "false" && Boolean(userId) && !isLocalWorkspaceMode();
    useEffect(() => {
        if (!hydrated || !isLocalWorkspaceMode()) return;
        void hydrateLocalCanvasProjectsFromBackend();
        const refreshLibrary = () => { void hydrateLocalCanvasProjectsFromBackend(); };
        if (openWindow) window.addEventListener("focus", refreshLibrary);
        void hydrateCanvasLibraryFolders().catch((error) => {
            message.error(error instanceof Error ? error.message : "文件夹列表读取失败");
        });
        return () => window.removeEventListener("focus", refreshLibrary);
    }, [hydrated, message, openWindow]);
    const [debouncedKeyword, setDebouncedKeyword] = useState("");
    useEffect(() => {
        const timer = window.setTimeout(() => setDebouncedKeyword(keyword.trim()), 250);
        return () => window.clearTimeout(timer);
    }, [keyword]);
    const libraryQuery = useInfiniteQuery({
        queryKey: ["canvas-library", userId, projectFilter, sort, debouncedKeyword],
        queryFn: ({ pageParam, signal }) => listWorkspaceCanvasProjectsPage({ page: pageParam, pageSize: 40, projectId: projectFilter, sort, query: debouncedKeyword, signal }),
        initialPageParam: 1,
        getNextPageParam: (last) => last.hasMore ? last.page + 1 : undefined,
        enabled: remoteMode && sessionHydrated,
    });
    const mode = searchParams.get("mode");
    const showingArchived = !mode && activityFilter === "archived";
    const groups = useMemo(() => remoteMode ? [] : groupCanvasWorkspaceProjects(localProjects)
        .filter(({ root }) => Boolean(root.libraryArchivedAt) === showingArchived), [localProjects, remoteMode, showingArchived]);
    const projects = useMemo<CanvasLibrarySummary[]>(() => remoteMode
        ? libraryQuery.data?.pages.flatMap((page) => page.projects) || []
        : groups.map(({ root, canvases }) => ({
            ...root, nodeCount: root.nodes.length, previewNodes: previewNodesForWorkspaceProject(canvases, canvasWorkspaceProjectId(root)),
        })), [groups, libraryQuery.data, remoteMode]);
    const totalProjects = remoteMode ? libraryQuery.data?.pages[0]?.total || 0 : projects.length;
    const selection = useCanvasUiStore((state) => state.selectedProjectIds);
    const deleteDialogOpen = useCanvasUiStore((state) => state.deleteProjectIds.length > 0);
    const setDeleteIds = useCanvasUiStore((state) => state.setDeleteProjectIds);
    const updateProject = useCanvasStore((state) => state.updateProject);
    const [historyOpen, setHistoryOpen] = useState(() => searchParams.get("history") === "all" || searchParams.get("history") === "deleted");
    const [associationOpen, setAssociationOpen] = useState(false);
    const [associationProjectId, setAssociationProjectId] = useState("");
    // 本地工作区的画布、文件夹与历史完全来自浏览器本地存储；项目关系查询只在远程工作区启用。
    const projectQuery = useQuery({ queryKey: ["projects", userId], queryFn: () => listProjects(), enabled: remoteMode && sessionHydrated });

    const { activityQuery, activityByRoot } = useProjectActivity(groups, !remoteMode && hydrated && !mode);
    const agentMode = mode === "new" || mode === "recent" || mode === "choose";
    const handoffMode = mode === "handoff";
    const forwardedQuery = agentMode || handoffMode || searchParams.get("agent") === "1" ? `?${searchParams.toString()}` : "";
    const preloadProject = useCallback(() => {
        void loadCanvasProjectPage();
    }, []);
    const enterProject = useCallback(
        (id: string) => {
            preloadProject();
            navigate(`/canvas/${id}${forwardedQuery}`);
        },
        [forwardedQuery, navigate, preloadProject],
    );
    const createAndEnter = () => {
        setCreationError(false);
        const { id, saved } = beginLocalCanvasProject("未命名项目", undefined, folderFilter === "all" ? undefined : { folderId: folderFilter });
        void saved.then(() => {
            // Only enter after the desktop repository has accepted the new canvas.
            if (searchParams.get("stay") !== "1") enterProject(id);
        }).catch((error) => {
            setCreationError(true);
            message.error(error instanceof Error ? error.message : "创建项目失败，请重试");
        });
    };
    const duplicateCanvasProject = useCallback(async (project: CanvasLibrarySummary) => {
        if (!remoteMode) {
            const sourceCanvases = listCanvasWorkspaceProjectCanvases(localProjects, project.id);
            let copiedWorkspaceProjectId: string | undefined;
            for (const [index, source] of sourceCanvases.entries()) {
                const copy = await createWorkspaceCanvasProject(index === 0 ? `${project.title || "未命名项目"} 副本` : source.title, source.projectId, {
                    canvasTitle: source.canvasTitle,
                    folderId: project.folderId,
                    timeline: source.timeline,
                    nodes: source.nodes,
                    connections: source.connections,
                    chatSessions: source.chatSessions,
                    activeChatId: source.activeChatId,
                }, copiedWorkspaceProjectId);
                copiedWorkspaceProjectId ||= copy.id;
            }
            if (!copiedWorkspaceProjectId) throw new Error("项目不存在");
            message.success(`项目副本已创建，共 ${sourceCanvases.length} 张画布`);
            enterProject(copiedWorkspaceProjectId);
            return;
        }
        const source = await loadCanvasProjectForEditing(project.id);
        if (!source) throw new Error("画布不存在");
        const copy = await createWorkspaceCanvasProject(`${source.title || project.title || "未命名项目"} 副本`, undefined, {
            nodes: source.nodes,
            connections: source.connections,
            chatSessions: source.chatSessions,
            activeChatId: source.activeChatId,
        });
        message.success("项目副本已创建");
        enterProject(copy.id);
    }, [enterProject, localProjects, message, remoteMode]);
    const filteredProjects = useMemo(() => {
        if (remoteMode) return projects;
        const query = keyword.trim().toLowerCase();
        // The root library represents uncategorized work alongside folder tiles.
        // Categorized projects must disappear from the root after being moved and
        // only reappear when their folder is opened.
        const scoped = projects.filter((project) => {
            if (projectFilter !== "all" && (projectFilter === "independent" ? project.projectId : project.projectId !== projectFilter)) return false;
            if (folderFilter !== "all" && project.folderId !== folderFilter) return false;
            if (activityFilter === "archived") return true;
            if (activityFilter !== "all") return Boolean(activityByRoot.get(project.id)?.[activityFilter]);
            return folderFilter !== "all" || !project.folderId;
        });
        const values = query ? scoped.filter((project) => project.title.toLowerCase().includes(query)) : [...scoped];
        values.sort((a, b) => (sort === "name" ? a.title.localeCompare(b.title, "zh-CN") : sort === "nodes" ? b.nodeCount - a.nodeCount : new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()));
        return values;
    }, [activityByRoot, activityFilter, folderFilter, keyword, projectFilter, projects, remoteMode, sort]);
    const projectNames = useMemo(() => new Map((projectQuery.data?.projects || []).map(({ project }) => [project.id, project.name])), [projectQuery.data]);
    const visibleProjects = remoteMode ? filteredProjects : filteredProjects.slice(0, loadedProjectCount);
    // A running job may finish while its project is selected. Batch actions
    // must only apply to cards still present in this view.
    const selectedIds = useMemo(() => {
        if (remoteMode || !selection.length) return selection;
        const visible = new Set(visibleProjects.map(({ id }) => id));
        return selection.filter((id) => visible.has(id));
    }, [remoteMode, selection, visibleProjects]);
    const hasMore = remoteMode ? libraryQuery.hasNextPage : visibleProjects.length < filteredProjects.length;
    const selectedProjects = projects.filter((project) => selectedIds.includes(project.id));
    const selectedCanvasIds = remoteMode ? selectedIds : canvasIdsForWorkspaceProjects(localProjects, selectedIds);
    const deleteSelectedProjects = () => setDeleteIds(selectedCanvasIds);
    const move = useMutation({
        mutationFn: async ({ ids, folderId, scope }: { ids: string[]; folderId?: string; scope: CapturedUserScope }) => {
            if (!userScopeMatches(scope)) throw new Error("工作区已切换");
            if (folderId && !folders.some((folder) => folder.id === folderId)) throw new Error("目标文件夹不存在");
            const state = useCanvasStore.getState();
            const canvasIds = canvasIdsForWorkspaceProjects(state.projects, ids);
            if (!canvasIds.length) throw new Error("项目已不存在");
            if (!remoteMode && !usesBrowserLocalResourceStore()) {
                // Load complete documents before changing a library summary.
                for (const id of canvasIds) {
                    if (!userScopeMatches(scope)) throw new Error("工作区已切换");
                    if (!await loadCanvasProjectForEditing(id)) throw new Error("未能读取项目，已停止移动");
                }
            }
            if (!userScopeMatches(scope)) throw new Error("工作区已切换");
            moveProjectsToFolder(canvasIds, folderId ?? "");
            await flushCanvasStorePersistence();
            if (!usesBrowserLocalResourceStore()) {
                for (const id of canvasIds) await syncLocalCanvasProjectToBackend(id, scope);
            }
        },
        onSuccess: (_, { ids, folderId, scope }) => {
            if (!userScopeMatches(scope)) return;
            useCanvasUiStore.getState().removeSelectedProjectIds(ids);
            message.success(folderId ? `已移动 ${ids.length} 个项目到文件夹` : "已移出文件夹");
        },
        onError: (error, { scope }) => {
            if (userScopeMatches(scope)) message.error(error instanceof Error ? error.message : "移动项目失败，请核对项目位置");
        },
    });
    // Folder tiles belong to the root library only. Once a folder is opened,
    // the grid represents that folder's contents; rendering the active folder
    // tile again makes an empty folder look like it contains itself.
    const visibleFolders = folderFilter === "all" && activityFilter === "all" ? folders : [];
    const activeFolder = folderFilter === "all" ? undefined : folders.find((folder) => folder.id === folderFilter);
    const projectFilterItems = useMemo(() => [{ key: "all", label: "全部画布" }, { key: "independent", label: "自由画布" }, ...(projectQuery.data?.projects || []).map(({ project }) => ({ key: project.id, label: project.name }))], [projectQuery.data]);
    const saveFolderRename = () => {
        const nextName = folderName.trim() || "未命名文件夹";
        const id = editingFolderId;
        setFolderName("");
        setEditingFolderId(null);
        setFolderDialogOpen(false);
        if (!id) return;
        void renameCanvasLibraryFolder(id, nextName).catch((error) => {
            message.error(error instanceof Error ? error.message : "文件夹没有保存成功");
        });
    };
    useEffect(() => {
        setLoadedProjectCount(50);
    }, [activityFilter, folderFilter, keyword, projectFilter, sort]);
    useEffect(() => {
        const node = loadMoreRef.current;
        if (!node || !hasMore) return;
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (!entry?.isIntersecting) return;
                if (remoteMode) {
                    if (!libraryQuery.isFetchingNextPage && !libraryQuery.isFetchNextPageError) void libraryQuery.fetchNextPage();
                } else setLoadedProjectCount((count) => Math.min(count + 50, filteredProjects.length));
            },
            { rootMargin: "600px" },
        );
        observer.observe(node);
        return () => observer.disconnect();
    }, [filteredProjects.length, visibleProjects.length, hasMore, remoteMode, libraryQuery.fetchNextPage, libraryQuery.isFetchingNextPage, libraryQuery.isFetchNextPageError]);
    const associateSelected = async (nextProjectId = associationProjectId) => {
        const projectId = nextProjectId || undefined;
        try {
            for (const id of selectedIds) await loadCanvasProjectForEditing(id);
            selectedIds.forEach((id) => updateProject(id, { projectId }));
            if (remoteMode) await saveRemoteUserDataNow();
            message.success(projectId ? "已加入项目" : "已移出项目，画布仍保留");
            setAssociationOpen(false);
        } catch (error) {
            message.error(error instanceof Error ? `画布关系保存失败：${error.message}` : "画布关系保存失败");
        }
    };
    const exportSelected = async () => {
        try {
            const selected = [];
            for (const id of selectedCanvasIds) {
                const project = await loadCanvasProjectForEditing(id);
                if (!project) throw new Error("画布不存在，无法导出");
                selected.push(project);
            }
            await reportOwnedMediaSave(message, exportCanvasProjects(selected, `${brandName}画布-${selected.length}个画布`, { folders }));
        } catch (error) { message.error(error instanceof Error ? error.message : "导出失败"); }
    };
    const importCanvas = async (file?: File) => {
        if (!file) return;
        const hideLoading = message.loading({ content: "正在解压并准备导入画布...", duration: 0 });
        try {
            const result = await restoreCanvasArchive(file, {
                onProjectProgress: (projectId, progress) => {
                    useSyncProgressStore.getState().setProjectProgress(projectId, progress);
                },
            });
            hideLoading();
            message.success(result.storage === "backend"
                ? `已导入 ${result.count} 个画布`
                : `已导入 ${result.count} 个画布并保存到本地`);
        } catch (error) {
            hideLoading();
            console.error("导入画布失败", error);
            message.error(error instanceof Error ? `导入失败：${error.message}` : "导入失败，请选择有效的画布压缩包");
        } finally {
            if (inputRef.current) inputRef.current.value = "";
        }
    };

    useEffect(() => {
        // Local desktop canvases do not depend on a browser login session. Waiting
        // for session hydration here can leave /canvas?mode=new on the opening
        // screen forever after an app restart, even though the local store is
        // already ready. Hosted mode still waits for both session and library.
        if (!hydrated || (remoteMode && (!sessionHydrated || !libraryQuery.isSuccess)) || autoOpenRef.current || (mode !== "new" && mode !== "recent" && mode !== "handoff")) return;
        // A new local canvas can be created while older projects are still
        // hydrating. Waiting for every historical canvas leaves this route on
        // the loading screen when one large project or cache write is slow.
        if (!remoteMode && mode !== "new" && (canvasHealth.loading || canvasHealth.error)) return;
        autoOpenRef.current = true;
        if (mode === "recent" && projects[0]?.id) {
            enterProject(projects[0].id);
            return;
        }
        const { id, saved } = beginLocalCanvasProject("未命名项目");
        void saved.then(() => enterProject(id)).catch((error) => {
            setCreationError(true);
            message.error(error instanceof Error ? error.message : "创建项目失败，请重试");
        });
    }, [hydrated, message, mode, projects, remoteMode, sessionHydrated, libraryQuery.isSuccess,canvasHealth]);

    if (!creationError && !libraryQuery.isError && !(canvasHealth.error && !remoteMode) && (mode === "new" || mode === "recent" || mode === "handoff")) return <main className="flex h-full items-center justify-center bg-background text-sm text-stone-500">正在打开画布...</main>;

    return (
        <WorkspacePage className="studio-collection-page lib-tv-project-page">
            <PageHeader
                title={activeFolder?.name || "全部项目"}
                leading={activeFolder ? <button type="button" className="libtv-project-breadcrumb-button" onClick={() => setFolderFilter("all")}>全部项目 /</button> : undefined}
                actions={(
                    <div className="libtv-project-actions">
                    <ExpandableSearch value={keyword} placeholder="搜索项目" onChange={setKeyword} />
                    {!remoteMode && !mode && (
                        <Select<LibraryFilter> ariaLabel="项目状态" className="w-32" value={activityFilter} onChange={setActivityFilter}
                            options={[{ label: "全部状态", value: "all" }, { label: "任务进行中", value: "running" }, { label: "资产待确认", value: "pending" }, { label: "已归档", value: "archived" }]} />
                    )}
                    {shortDramaEnabled && <Button onClick={() => navigate("/projects/series")}>短剧工作台</Button>}
                    <Button icon={<Upload />} disabled={!hydrated} onClick={() => inputRef.current?.click()}>导入画布</Button>
                    <Button icon={<Trash2 />} onClick={() => setHistoryOpen(true)}>回收站</Button>
                    <Button icon={<FolderPlus />} disabled={!hydrated} onClick={() => {
                        void createCanvasLibraryFolder("未命名文件夹").catch((error) => {
                            message.error(error instanceof Error ? error.message : "文件夹没有保存成功");
                        });
                    }}>新建文件夹</Button>
                    </div>
                )}
            />

            <div className="collection-content">
                {archiveUndo && userScopeMatches(archiveUndo.scope) && localProjects.some((p) => p.id === archiveUndo.id && p.libraryArchivedAt) && (
                    <Alert className="mb-3" type="success" showIcon closable onClose={() => setArchiveUndo(null)}
                        title={`「${archiveUndo.title}」已归档，原画布和素材已保留`}
                        action={<Button size="small" loading={archive.isPending} onClick={() => archive.mutate(archiveUndo)}>撤销归档</Button>} />
                )}
                {selectedIds.length ? (
                    <div className="collection-selection-bar">
                        <strong className="mr-auto font-medium">已选 {selectedIds.length} 个项目</strong>
                        {!remoteMode && folders.length > 0 && (
                            <Dropdown trigger={["click"]} menu={{ items: [
                                { key: "root", label: "未分类", onClick: () => move.mutate({ ids: selectedIds, scope: captureUserScope() }) },
                                ...folders.map((folder) => ({ key: folder.id, label: folder.name, onClick: () => move.mutate({ ids: selectedIds, folderId: folder.id, scope: captureUserScope() }) })),
                            ] }}>
                                <Button size="small" loading={move.isPending}>移动至文件夹</Button>
                            </Dropdown>
                        )}
                        {remoteMode ? <>
                            <Button
                                size="small"
                                disabled={!hydrated || projectQuery.isLoading}
                                onClick={() => {
                                    setAssociationProjectId(selectedProjects[0]?.projectId || "");
                                    setAssociationOpen(true);
                                }}
                            >
                                加入项目
                            </Button>
                            {selectedProjects.some((project) => project.projectId) ? (
                                <Button
                                    size="small"
                                    disabled={!hydrated}
                                    onClick={() => {
                                        setAssociationProjectId("");
                                        void associateSelected("");
                                    }}
                                >
                                    移出项目
                                </Button>
                            ) : null}
                        </> : null}
                        <Button size="small" disabled={!hydrated} icon={<Download className="size-3.5" />} onClick={() => void exportSelected()}>
                            导出
                        </Button>
                        <Button size="small" danger disabled={!hydrated} onClick={deleteSelectedProjects}>
                            删除
                        </Button>
                    </div>
                ) : null}

                {!remoteMode && canvasHealth.error ? <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 text-sm"><span>{canvasHealth.error}</span><Button loading={canvasHealth.loading} onClick={()=>void hydrateLocalCanvasProjectsFromBackend()}>重试加载</Button></div> : null}
                {remoteMode && libraryQuery.isError ? (
                    <div role="alert">画布列表读取失败<Button onClick={() => void libraryQuery.refetch()}>重试</Button></div>
                ) : !hydrated || (remoteMode && libraryQuery.isPending) ? (
                    <WorkspaceLoadingState label="正在恢复画布" detail="读取本地缓存与账号同步状态" />
                ) : filterByActivity && activityQuery.isError ? (
                    <WorkspaceState icon="canvas" title="暂时无法读取项目状态" description="仍可切回全部状态打开项目。" action={<Button onClick={() => void activityQuery.refetch()}>重新读取</Button>} />
                ) : filterByActivity && activityQuery.isFetching && !activityQuery.data ? (
                    <WorkspaceLoadingState label="正在汇总项目状态" />
                ) : activityFilter === "archived" && !visibleProjects.length ? (
                    <WorkspaceState icon="canvas" title="没有匹配的归档项目" description="可从项目卡片的更多操作中归档整个项目。" action={<Button onClick={() => setActivityFilter("all")}>返回项目列表</Button>} />
                ) : activityFilter !== "all" && !visibleProjects.length ? (
                    <WorkspaceState icon="canvas" title="没有匹配的项目" description={activityFilter === "running" ? "当前范围内没有排队或运行中的任务。" : "当前范围内没有待确认的短剧资产。"} action={<Button onClick={() => setActivityFilter("all")}>查看全部状态</Button>} />
                ) : visibleProjects.length || (!keyword && projectFilter === "all") ? (
                    <CollectionGrid className="canvas-collection-grid">
                        {activityFilter === "all" && <div className="libtv-create-project-entry">
                            <article className="libtv-create-project-card" role="button" tabIndex={0} onClick={createAndEnter} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); createAndEnter(); } }}>
                                <div className="libtv-create-project-icon"><Plus /></div>
                                <strong>开始创作</strong>
                            </article>
                            <p className="libtv-create-project-subtitle">创建新的视频项目</p>
                        </div>}
                        {visibleFolders.map((folder) => <CanvasLibraryFolderTile key={folder.id} folder={folder} onOpen={() => setFolderFilter(folder.id)} onRename={() => { setFolderName(folder.name); setEditingFolderId(folder.id); setFolderDialogOpen(true); }} onDelete={() => setDeletingFolder({ id: folder.id, name: folder.name, scope: captureUserScope() })} onCoverChange={(dataUrl) => {
                            void persistCanvasFolderCover(folder.id, dataUrl).then(() => {
                                message.success("文件夹封面已更新");
                            }).catch((error) => {
                                message.error(error instanceof Error ? error.message : "封面没有保存成功");
                            });
                        }} />)}
                        {visibleProjects.map((project) => (
                            <CanvasFolderCard
                                key={project.id}
                                project={project}
                                activity={activityByRoot.get(project.id)}
                                archiveBusy={archive.isPending}
                                onArchive={remoteMode || mode ? undefined : () => archive.mutate({
                                    id: project.id, title: project.title, revision: project.revision,
                                    archived: !project.libraryArchivedAt, scope: captureUserScope(),
                                })}
                                projectName={project.projectId ? projectNames.get(project.projectId) || "未同步项目" : undefined}
                                folders={folders}
                                onMoveToFolder={(folderId) => { if (!move.isPending) move.mutate({ ids: [project.id], folderId, scope: captureUserScope() }); }}
                                onDuplicate={() => duplicateCanvasProject(project)}
                                onDelete={() => {
                                    setDeleteIds(remoteMode ? [project.id] : canvasIdsForWorkspaceProjects(localProjects, [project.id]));
                                }}
                                onClick={() => enterProject(project.id)}
                                onOpenWindow={openWindow && !forwardedQuery ? () => {
                                    void openWindow(project.id).catch(() => message.error("无法打开画布窗口，请重试"));
                                } : undefined}
                                onPrefetch={preloadProject}
                            />
                        ))}
                    </CollectionGrid>
                ) : (
                    <WorkspaceState icon="canvas" title={canvasHealth.error ? "项目暂时无法加载" : keyword || projectFilter !== "all" || folderFilter !== "all" ? "没有匹配的项目" : "让第一个想法落在画布上"} description={canvasHealth.error || (keyword || projectFilter !== "all" || folderFilter !== "all" ? "换一个名称或重置筛选条件。" : "图片、分镜和灵感，都可以在这里自由组织。")} action={canvasHealth.error ? <Button loading={canvasHealth.loading} onClick={()=>void hydrateLocalCanvasProjectsFromBackend()}>重试加载</Button> : !keyword && projectFilter === "all" && folderFilter === "all" ? <Button type="primary" icon={<Plus />} disabled={!hydrated} onClick={createAndEnter}>新建项目</Button> : undefined} />
                )}
                {hydrated && visibleProjects.length && (hasMore || libraryQuery.isFetchNextPageError) ? (
                    <div ref={loadMoreRef} className="library-load-more" aria-live="polite">
                        {libraryQuery.isFetchNextPageError ? <Button onClick={() => void libraryQuery.fetchNextPage()}>加载失败，重试</Button> : hasMore ? "继续下滑加载更多" : `已加载全部 ${filteredProjects.length} 个画布`}
                    </div>
                ) : null}
            </div>

            <input ref={inputRef} type="file" accept="application/zip,.zip" className="hidden" onChange={(event) => void importCanvas(event.target.files?.[0])} />
            <Modal
                className="libtv-folder-dialog"
                wrapClassName="libtv-folder-dialog-wrap"
                title="重命名文件夹"
                open={folderDialogOpen}
                okText="保存"
                okButtonProps={{ type: "default" }}
                cancelText="取消"
                onCancel={() => { setFolderDialogOpen(false); setEditingFolderId(null); setFolderName(""); }}
                onOk={saveFolderRename}
            >
                <Input autoFocus value={folderName} placeholder="例如：短片项目" onChange={(event) => setFolderName(event.target.value)} onPressEnter={saveFolderRename} />
            </Modal>
            <Modal
                title="加入项目"
                open={associationOpen}
                okText="保存关联"
                cancelText="取消"
                okButtonProps={{ disabled: !associationProjectId, loading: projectQuery.isFetching }}
                onCancel={() => setAssociationOpen(false)}
                onOk={() => void associateSelected()}
            >
                <p className="mb-3 text-sm text-foreground/60">选中的画布会保留原有节点和本地媒体，只增加项目关联。</p>
                <Select
                    className="w-full"
                    value={associationProjectId || undefined}
                    placeholder="选择项目"
                    options={(projectQuery.data?.projects || []).map((item) => ({ label: item.project.name, value: item.project.id }))}
                    onChange={setAssociationProjectId}
                />
            </Modal>
            <RecycleBinDialog open={historyOpen} onClose={() => setHistoryOpen(false)} />
            {deletingFolder ? <CanvasDeleteConfirmation scope={deletingFolder.scope} title={`删除文件夹「${deletingFolder.name}」？`}
                description={`将删除此文件夹及其中 ${localProjects.filter((project) => project.folderId === deletingFolder.id).length} 个画布，画布里的节点和连线也会一起移除。`}
                onCancel={() => setDeletingFolder(null)} onConfirm={async (assertCurrent) => {
                    const folderId = deletingFolder.id;
                    const ids = useCanvasStore.getState().projects.filter((project) => project.folderId === folderId).map((project) => project.id);
                    if (ids.length) await deleteLocalCanvasProjects(ids);
                    assertCurrent();
                    await deleteCanvasLibraryFolder(folderId);
                    assertCurrent();
                    message.success(ids.length ? `已删除文件夹及其中 ${ids.length} 个画布` : "文件夹已删除");
                }} /> : null}
            {deleteDialogOpen ? <Suspense fallback={null}><CanvasDeleteProjectsDialog /></Suspense> : null}
        </WorkspacePage>
    );
}

function CanvasLibraryFolderTile({ folder, onOpen, onRename, onDelete, onCoverChange }: { folder: { id: string; name: string; updatedAt: string; coverDataUrl?: string; unsaved?: boolean; saveError?: string }; onOpen: () => void; onRename: () => void; onDelete: () => void; onCoverChange: (dataUrl: string) => void }) {
    const { message } = App.useApp();
    const coverInputRef = useRef<HTMLInputElement>(null);
    const chooseCover = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith("image/")) { message.error("封面请选择图片文件"); return; }
        if (file.size > 12 * 1024 * 1024) { message.error("封面图片不能超过 12MB"); return; }
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result !== "string") return;
            const image = new Image();
            image.onload = () => {
                const maxSize = 1280;
                const scale = Math.min(1, maxSize / Math.max(image.naturalWidth, image.naturalHeight));
                const canvas = document.createElement("canvas");
                canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
                canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
                canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
                onCoverChange(canvas.toDataURL("image/jpeg", 0.84));
            };
            image.src = reader.result;
        };
        reader.readAsDataURL(file);
        event.target.value = "";
    };
    return (
        <LibraryCardShell
            ariaLabel={`打开文件夹 ${folder.name}`}
            className="libtv-folder-card"
            updatedAt={folder.updatedAt}
            onOpen={onOpen}
            title={folder.saveError ? `${folder.name} · 保存失败` : folder.unsaved ? `${folder.name} · 未保存` : folder.name}
            cover={<div className={cn("libtv-folder-cover-art", folder.coverDataUrl && "has-custom-cover")} style={folder.coverDataUrl ? { backgroundImage: `url(${folder.coverDataUrl})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined} />}
            actions={<>
                <Dropdown
                trigger={["click"]}
                placement="bottomRight"
                overlayClassName="project-library-menu folder-library-menu"
                menu={{
                    onClick: ({ domEvent }) => domEvent.stopPropagation(),
                    items: [
                        { key: "open", label: "打开", onClick: onOpen },
                        { key: "rename", label: "重命名", onClick: onRename },
                        { key: "cover", label: "更换封面", onClick: () => coverInputRef.current?.click() },
                        { type: "divider" },
                        { key: "delete", danger: true, label: "删除文件夹", onClick: onDelete },
                    ],
                }}
                >
                    <button type="button" className="product-icon-button libtv-folder-card-more" aria-label={`${folder.name} 文件夹操作`} title="更多操作" onClick={(event) => event.stopPropagation()}><MoreHorizontal /></button>
                </Dropdown>
                <input ref={coverInputRef} type="file" accept="image/*" className="hidden" onChange={chooseCover} />
            </>}
        />
    );
}
