import { ChevronRight, PanelLeft, Home, Plug, Plus, Settings2, HardDrive, Sun, Moon, UserRound } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { App } from "antd";

import { BrandWordmark } from "@/components/brand/brand-logo";
import { WorkspaceSidebarUpdate } from "@/components/layout/workspace-sidebar-update";
import { WorkspaceSidebarSocialLinks } from "@/components/layout/workspace-sidebar-social-links";
import { Kbd } from "@/components/ui/base/kbd";
import { navigationTools, type NavigationToolSlug } from "@/constant/navigation-tools";
import { activeSettingsSection } from "@/lib/settings-navigation";
import { cn } from "@/lib/utils";
import { preloadWorkspaceRoute } from "@/lib/workspace-route-modules";
import { useUserStore, type FeatureAvailability } from "@/stores/use-user-store";
import { useAppearanceStore } from "@/stores/use-appearance-store";
import { useThemeStore } from "@/stores/use-theme-store";
import { useCanvasStore, type CanvasProject } from "@/stores/canvas/use-canvas-store";
import { canvasWorkspaceProjectId, groupCanvasWorkspaceProjects, listCanvasWorkspaceProjectCanvases, workspaceCanvasOptions } from "@/lib/canvas/canvas-workspace-project";
import { captureUserScope, userScopeMatches } from "@/lib/user-scope-guard";
import { createWorkspaceCanvasProject } from "@/services/workspace-project-repository";
import { useProjectActivity } from "@/hooks/use-project-activity";
import { isLocalWorkspaceMode } from "@/services/workspace-mode";
import { getDesktopAppBinding } from "@/services/desktop-runtime";
import { AnimatedThemeToggler } from "@/components/ui/animated-theme-toggler";
import { OnboardingEntry } from "@/components/onboarding/first-creation-guide";

export type WorkspaceNavItem = {
    id: string;
    title: string;
    icon?: ComponentType<{ className?: string; strokeWidth?: number }>;
    to?: string;
    shortcut?: string;
    badge?: string | number;
    disabled?: boolean;
    action?: "search";
    children?: WorkspaceNavItem[];
    workspace?: { root: CanvasProject; canvases: CanvasProject[] };
};

type WorkspaceNavGroup = {
    heading?: string;
    items: WorkspaceNavItem[];
};

function toolItem(slug: NavigationToolSlug, to: string): WorkspaceNavItem {
    const tool = navigationTools.find((item) => item.slug === slug);
    return { id: slug, title: tool?.label ?? slug, icon: tool?.icon, to };
}

function buildNav(features: FeatureAvailability): { groups: WorkspaceNavGroup[]; footer: WorkspaceNavItem[] } {
    const groups: WorkspaceNavGroup[] = [
        {
            items: [
                { id: "new", title: "新建项目", icon: Plus, to: "/canvas?mode=new" },
            ],
        },
        {
            items: [
                { id: "home", title: "首页", icon: Home, to: "/" },
                { ...toolItem("canvas", "/project"), title: "项目" },
                { ...toolItem("assets", "/assets"), title: "资产" },
                ...(features.taskCenterEnabled ? [{ ...toolItem("tasks", "/tasks"), title: "任务中心" }] : []),
                toolItem("skills", "/skills"),
                ...(features.pluginCenterEnabled ? [toolItem("plugins", "/plugins")] : []),
                { id: "settings:channels", title: "模型配置", icon: Settings2, to: "/settings?section=channels" },
                ...(getDesktopAppBinding()?.StorageSettings ? [{ id: "settings:storage", title: "存储设置", icon: HardDrive, to: "/settings?section=storage" }] : []),
                { id: "agents", title: "千寻聚合 MCP", icon: Plug, to: "/agents" },
            ],
        },
    ];

    return { groups, footer: [{ id: "settings:account", title: "账号与登录", icon: UserRound, to: "/settings?section=account" }] };
}

function WorkspaceSwitcher({ collapsed, onNavigate, onExpand, onCollapse }: { collapsed: boolean; onNavigate: () => void; onExpand: () => void; onCollapse: () => void }) {
    const appearance = useAppearanceStore((state) => state.appearance);

    if (collapsed) {
        return (
            <div className="app-workspace-sidebar-rail-header shrink-0">
                <button type="button" className="app-workspace-sidebar-rail-button" aria-label="展开侧栏菜单" title="展开侧栏菜单" onClick={onExpand}>
                    <PanelLeft className="size-4" strokeWidth={1.7} />
                </button>
            </div>
        );
    }

    return (
        <div className="app-workspace-sidebar-brand-row relative shrink-0 px-3 pt-3">
            <Link to="/" onClick={onNavigate} className="app-workspace-sidebar-brand-button group" aria-label={`${appearance.brandName}首页`}>
                <span className="flex min-w-0 items-center gap-2">
                    <span className="flex min-w-0">
                        <BrandWordmark className="app-workspace-brand-wordmark truncate text-[var(--fs-body)] leading-none font-semibold" />
                    </span>
                </span>
            </Link>
            <button type="button" className="app-workspace-sidebar-collapse-button" aria-label="收起侧栏" title="收起侧栏" onClick={onCollapse}>
                <PanelLeft className="size-4" strokeWidth={1.7} />
            </button>
        </div>
    );
}

function NavItem({
    item,
    activeId,
    onSelect,
    onOpenSearch,
    level = 0,
    collapsed = false,
}: {
    item: WorkspaceNavItem;
    activeId: string;
    onSelect: (id: string) => void;
    onOpenSearch: () => void;
    level?: number;
    collapsed?: boolean;
}) {
    const isActive = activeId === item.id || (item.id === "settings" && activeId.startsWith("settings:"));
    const hasChildren = Boolean(item.children?.length);
    const [isOpen, setIsOpen] = useState(false);

    // 激活分支自动展开（如设置分区子项），保证当前位置可见。
    useEffect(() => {
        if (isActive && hasChildren) setIsOpen(true);
    }, [isActive, hasChildren]);

    const Icon = item.icon;
    const rowStyle = collapsed ? undefined : ({ paddingLeft: `${level * 12 + 10}px` } as CSSProperties);

    const rowContent = (
        <>
            <span className="app-workspace-nav-main flex min-w-0 items-center gap-2.5">
                {Icon ? (
                    <span className="app-workspace-nav-icon" aria-hidden>
                        <Icon className="size-4 shrink-0" strokeWidth={1.8} />
                    </span>
                ) : (
                    <span className="size-1.5 shrink-0 rounded-full bg-current opacity-40" aria-hidden />
                )}
                {!collapsed ? <span className="app-workspace-nav-title truncate">{item.title}</span> : null}
            </span>
            <span className="app-workspace-nav-meta flex shrink-0 items-center gap-2">
                {item.disabled && !collapsed ? <span className="text-[var(--fs-micro)] font-normal text-foreground/35">正在开发</span> : null}
                {item.shortcut ? (
                    <Kbd className="hidden group-hover:inline-flex">{item.shortcut}</Kbd>
                ) : null}
                {item.badge !== undefined ? <span className="flex min-w-5 items-center justify-center rounded-full bg-primary/10 px-1.5 py-0.5 text-[var(--fs-tiny)] font-medium tabular-nums text-primary">{item.badge}</span> : null}
                {hasChildren ? <ChevronRight className={cn("size-3.5 shrink-0 text-foreground/40 transition-transform duration-200", isOpen && "rotate-90")} strokeWidth={2} /> : null}
            </span>
        </>
    );

    const rowClassName = cn(
        "app-workspace-nav-link group relative isolate flex min-h-11 w-full items-center justify-between gap-2 rounded-[var(--r-md)] px-3 py-2 text-[var(--fs-body)] transition-[color,transform] duration-200 select-none",
        collapsed && "is-collapsed",
        item.disabled ? "is-disabled text-foreground/30" : isActive ? "is-active font-medium" : "text-foreground/62 hover:bg-surface-hover hover:text-foreground",
    );
    const handleClick = () => {
        if (item.action === "search") {
            onOpenSearch();
            return;
        }
        if (hasChildren) {
            setIsOpen((open) => !open);
            return;
        }
        onSelect(item.id);
    };

    // 局部 const：闭包内 TS 保留窄化，供 preload 回调使用。
    const linkTo = item.to;
    const disabledLabel = item.disabled ? `${item.title}：正在开发` : undefined;

    return (
        <div className="flex w-full flex-col">
            {linkTo && !item.disabled ? (
                <Link
                    to={linkTo}
                    aria-current={isActive ? "page" : undefined}
                    className={rowClassName}
                    data-nav-id={item.id}
                    style={rowStyle}
                    aria-label={collapsed ? item.title : undefined}
                    title={collapsed || item.id.startsWith("recent:") ? item.title : undefined}
                    onClick={handleClick}
                    onFocus={() => preloadWorkspaceRoute(linkTo)}
                    onPointerDown={() => preloadWorkspaceRoute(linkTo)}
                    onPointerEnter={() => preloadWorkspaceRoute(linkTo)}
                >
                    {rowContent}
                </Link>
            ) : item.disabled ? (
                <span className={rowClassName} data-nav-id={item.id} style={rowStyle} aria-disabled="true" title={disabledLabel}>
                    {rowContent}
                </span>
            ) : (
                <button type="button" className={rowClassName} data-nav-id={item.id} style={rowStyle} aria-label={collapsed ? item.title : undefined} title={collapsed ? item.title : undefined} onClick={handleClick} aria-expanded={hasChildren ? isOpen : undefined}>
                    {rowContent}
                </button>
            )}

            {hasChildren && !collapsed ? (
                <div className={cn("grid transition-[grid-template-rows,opacity] duration-300 ease-in-out", isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
                    <div className="relative flex min-h-0 flex-col gap-0.5 overflow-hidden pt-0.5">
                        <span className="app-workspace-nav-guide-line" style={{ left: `${(level + 1) * 12 + 12.5}px` }} />
                        {item.children!.map((child) => (
                            <NavItem key={child.id} item={child} activeId={activeId} onSelect={onSelect} onOpenSearch={onOpenSearch} level={level + 1} collapsed={false} />
                        ))}
                    </div>
                </div>
            ) : null}
        </div>
    );
}

function NavGroup({ group, activeId, onNavigate, onOpenSearch, collapsed }: { group: WorkspaceNavGroup; activeId: string; onNavigate: () => void; onOpenSearch: () => void; collapsed: boolean }) {
    const [isOpen, setIsOpen] = useState(true);
    const hasActive = group.items.some((item) => item.id === activeId || (item.id === "settings" && activeId.startsWith("settings:")));

    // 激活项所在分组自动展开，保证当前位置可见。
    useEffect(() => {
        if (hasActive) setIsOpen(true);
    }, [hasActive]);

    const content = (
        <div className="flex flex-col gap-2">
            {group.items.map((item) => (
                item.workspace
                    ? <ProjectBranch key={item.id} item={item} workspace={item.workspace} onNavigate={onNavigate} />
                    : <NavItem key={item.id} item={item} activeId={activeId} onSelect={onNavigate} onOpenSearch={onOpenSearch} collapsed={collapsed} />
            ))}
        </div>
    );

    // 无标题分组（核心导航入口）常驻展示，不做折叠。
    if (!group.heading || collapsed) {
        return <div className="app-workspace-nav-group flex shrink-0 flex-col" data-nav-group-heading={group.heading || ""}>{content}</div>;
    }

    return (
        <div className="app-workspace-nav-group flex shrink-0 flex-col" data-nav-group-heading={group.heading}>
            <button type="button" onClick={() => setIsOpen((open) => !open)} aria-expanded={isOpen} className="app-workspace-nav-group-toggle select-none">
                <span className="app-workspace-nav-group-label">{group.heading}</span>
                <ChevronRight className={cn("size-3.5 shrink-0 text-foreground/35 transition-transform duration-200", isOpen && "rotate-90")} strokeWidth={2} />
            </button>
            <div className={cn("grid transition-[grid-template-rows,opacity] duration-300 ease-in-out", isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
                <div className="min-h-0 overflow-hidden pt-0.5">{content}</div>
            </div>
        </div>
    );
}

function ProjectBranch({ item, workspace, onNavigate }: {
    item: WorkspaceNavItem;
    workspace: NonNullable<WorkspaceNavItem["workspace"]>;
    onNavigate: () => void;
}) {
    const { root, canvases } = workspace;
    const [expanded, setExpanded] = useState(false);
    const [search, setSearch] = useState("");
    const [creating, setCreating] = useState(false);
    const { message } = App.useApp();
    const navigate = useNavigate();
    const options = useMemo(() => expanded ? workspaceCanvasOptions(listCanvasWorkspaceProjectCanvases(canvases, root.id)) : [], [canvases, expanded, root.id]);
    const matches = options.filter(({ title }) => title.toLowerCase().includes(search.trim().toLowerCase()));

    async function addCanvas() {
        if (creating) return;
        const scope = captureUserScope();
        setCreating(true);
        try {
            const { id } = await createWorkspaceCanvasProject("未命名画布", root.projectId, undefined, canvasWorkspaceProjectId(root));
            if (!userScopeMatches(scope)) return;
            onNavigate();
            navigate("/canvas/" + encodeURIComponent(id));
        } catch (error) {
            if (userScopeMatches(scope)) message.error(error instanceof Error ? error.message : "新建画布失败");
        } finally {
            setCreating(false);
        }
    }

    return (
        <div className="min-w-0">
            <div className="flex items-center rounded-lg text-foreground/70 hover:bg-surface-hover">
                <button type="button" className="grid size-7 shrink-0 place-items-center rounded-md hover:bg-foreground/5"
                    aria-label={`${expanded ? "收起" : "展开"}${item.title}的画布`} aria-expanded={expanded}
                    onClick={() => setExpanded(!expanded)}>
                    <ChevronRight className={cn("size-3.5", expanded && "rotate-90")} />
                </button>
                <Link to={item.to!} data-nav-id={item.id} title={[item.title, item.badge].filter(Boolean).join(" · ")}
                    className="flex min-w-0 flex-1 items-center gap-1 py-2 text-sm hover:text-foreground" onClick={onNavigate}
                    onPointerEnter={() => preloadWorkspaceRoute(item.to!)}>
                    <span className="truncate">{item.title}</span>
                    <span className="text-xs opacity-60">{canvases.length}</span>
                </Link>
                <button type="button" aria-label={`在${item.title}中新建画布`} disabled={creating} onClick={addCanvas}
                    className="grid size-7 shrink-0 place-items-center rounded-md hover:bg-foreground/5">
                    {creating ? "…" : <Plus className="size-3.5" />}
                </button>
            </div>
            {item.badge && <div className="ml-7 text-xs text-primary">{item.badge}</div>}
            {expanded && (
                <div className="ml-3.5 border-l border-foreground/10 pl-3">
                    {canvases.length > 1 && <input type="search" aria-label={`搜索${item.title}的画布`} placeholder="搜索画布或集数"
                        className="my-1 w-full rounded-md border border-foreground/10 bg-transparent px-2 py-1.5 text-xs text-foreground"
                        value={search} onChange={(event) => setSearch(event.target.value)} />}
                    <div className="thin-scrollbar max-h-60 overflow-y-auto">
                        {matches.map(({ id, title }) => (
                            <Link key={id} title={title} to={"/canvas/" + encodeURIComponent(id)} onClick={onNavigate}
                                className="block truncate rounded-md px-2 py-1.5 text-sm text-foreground/70 hover:bg-surface-hover hover:text-foreground">{title}</Link>
                        ))}
                        {!matches.length && <div className="py-2 text-xs text-foreground/50">未找到画布</div>}
                    </div>
                </div>
            )}
        </div>
    );
}

function RecentProjects({ onNavigate, onOpenSearch }: { onNavigate: () => void; onOpenSearch: () => void }) {
    const [showAll, setShowAll] = useState(false);
    const canvases = useCanvasStore((state) => state.projects);
    const hydrated = useCanvasStore((state) => state.hydrated);
    const { pathname } = useLocation();
    const recent = useMemo(() => {
        if (!hydrated) return [];
        return groupCanvasWorkspaceProjects(canvases)
            .filter(({ root }) => !root.libraryArchivedAt)
            .map((group) => ({
                ...group,
                latest: group.canvases.reduce((a, b) => a.updatedAt > b.updatedAt ? a : b),
            }))
            .sort((a, b) => b.latest.updatedAt.localeCompare(a.latest.updatedAt));
    }, [canvases, hydrated]);
    // The project library already refreshes the same cache while it is open.
    const { activityByRoot } = useProjectActivity(recent, !["/canvas", "/project", "/projects"].includes(pathname));
    if (!recent.length) return null;
    const items = (showAll ? recent : recent.slice(0, 5)).map(({ root, latest, canvases }) => {
        const activity = activityByRoot.get(root.id);
        const badges = [];
        if (activity?.running) badges.push(`${activity.running} 进行中`);
        if (activity?.pending) badges.push(`${activity.pending} 待确认`);
        return { id: "recent:" + root.id, title: root.title || "未命名项目", to: "/canvas/" + encodeURIComponent(latest.id), badge: badges.join(" · ") || undefined, workspace: { root, canvases } };
    });
    return <>
        <NavGroup group={{ heading: "最近项目", items }} activeId="" collapsed={false} onNavigate={onNavigate} onOpenSearch={onOpenSearch} />
        {recent.length > 5 && <button type="button" className="shrink-0 px-3 py-2 text-left text-xs text-foreground/60 hover:text-foreground" onClick={() => setShowAll(!showAll)}>
            {showAll ? "仅显示最近五项" : `显示全部 ${recent.length} 个项目`}
        </button>}
    </>;
}

export function WorkspaceSidebarNav({ collapsed, onNavigate, onOpenSearch, onExpand, onCollapse }: { collapsed: boolean; onNavigate: () => void; onOpenSearch: () => void; onExpand: () => void; onCollapse: () => void }) {
    const theme = useThemeStore((state) => state.theme);
    const setTheme = useThemeStore((state) => state.setTheme);
    const { pathname } = useLocation();
    const [searchParams] = useSearchParams();
    const features = useUserStore((state) => state.features);
    const { groups, footer } = useMemo(() => buildNav(features), [features]);

    const rawSlug = pathname.split("/").filter(Boolean)[0] || "home";
    const slug = rawSlug === "project" || rawSlug === "projects" ? "canvas" : rawSlug;
    const section = activeSettingsSection(searchParams.get("section"), Boolean(getDesktopAppBinding()?.StorageSettings));
    const activeId = slug === "settings" ? `settings:${section === "diagnostics" ? "channels" : section}` : slug;

    const scrollRef = useRef<HTMLDivElement>(null);
    const [scrollState, setScrollState] = useState({ hasTopFade: false, hasBottomFade: false });
    const handleScroll = () => {
        const element = scrollRef.current;
        if (!element) return;
        const { scrollTop, scrollHeight, clientHeight } = element;
        setScrollState({
            hasTopFade: scrollTop > 0,
            hasBottomFade: scrollTop + clientHeight < scrollHeight - 1,
        });
    };
    useEffect(() => {
        handleScroll();
    }, [groups]);

    return (
        <div className={cn("app-workspace-sidebar-nav flex h-full shrink-0 flex-col", collapsed && "is-collapsed")}>
            <WorkspaceSwitcher collapsed={collapsed} onNavigate={onNavigate} onExpand={onExpand} onCollapse={onCollapse} />

            <div
                ref={scrollRef}
                onScroll={handleScroll}
                className={cn("app-workspace-sidebar-scroll-area flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-3 pb-3 pt-7", collapsed && "is-collapsed", scrollState.hasTopFade && "has-top-fade", scrollState.hasBottomFade && "has-bottom-fade")}
            >
                {groups.map((group, index) => (
                    <NavGroup key={index} group={group} activeId={activeId} onNavigate={onNavigate} onOpenSearch={onOpenSearch} collapsed={collapsed} />
                ))}
                {!collapsed && isLocalWorkspaceMode() && <RecentProjects onNavigate={onNavigate} onOpenSearch={onOpenSearch} />}
            </div>

            <div className="app-workspace-sidebar-footer shrink-0 px-3 py-3">
                {footer.length ? (
                    <div className="flex flex-col gap-0.5">
                        {footer.map((item) => (
                            <NavItem key={item.id} item={item} activeId={activeId} onSelect={onNavigate} onOpenSearch={onOpenSearch} collapsed={collapsed} />
                        ))}
                    </div>
                ) : null}
                <div className={cn("app-workspace-sidebar-utility-row", collapsed && "is-collapsed")}>
                    <WorkspaceSidebarUpdate collapsed={collapsed} />
                    <div className="app-workspace-sidebar-tools">
                    <OnboardingEntry compact />
                    <WorkspaceSidebarSocialLinks />
                    <AnimatedThemeToggler theme={theme} onThemeChange={setTheme} aria-label={theme === "dark" ? "切换到浅色模式" : "切换到深色模式"} title={theme === "dark" ? "切换到浅色模式" : "切换到深色模式"} className="app-workspace-theme-action">
                        {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
                    </AnimatedThemeToggler>
                    </div>
                </div>
            </div>
        </div>
    );
}
