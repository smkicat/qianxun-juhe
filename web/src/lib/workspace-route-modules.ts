const workspaceRouteLoaders = {
    agents: () => import("@/pages/agents"),
    home: () => import("@/pages/home"),
    assets: () => import("@/pages/assets"),
    tasks: () => import("@/pages/tasks"),
    skills: () => import("@/pages/skills"),
    plugins: () => import("@/pages/plugins"),
    canvas: () => import("@/pages/canvas"),
    create: () => import("@/pages/create"),
    settings: () => import("@/pages/settings"),
    projects: () => import("@/pages/projects"),
    projectDetail: () => import("@/pages/projects/detail"),
};

export const loadAgentsPage = workspaceRouteLoaders.agents;
export const loadAssetsPage = workspaceRouteLoaders.assets;
export const loadTasksPage = workspaceRouteLoaders.tasks;
export const loadSkillsPage = workspaceRouteLoaders.skills;
export const loadPluginsPage = workspaceRouteLoaders.plugins;
export const loadHomePage = workspaceRouteLoaders.home;
export const loadCanvasPage = workspaceRouteLoaders.canvas;
export const loadCanvasProjectPage = () => import("@/pages/canvas/project");
export const loadCreatePage = workspaceRouteLoaders.create;
export const loadSettingsPage = workspaceRouteLoaders.settings;
export const loadProjectDetailPage = workspaceRouteLoaders.projectDetail;
export const loadProjectsPage = workspaceRouteLoaders.projects;

export function preloadWorkspaceRoute(pathnameOrSlug: string) {
    const segments = pathnameOrSlug.split(/[?#]/, 1)[0].split("/").filter(Boolean);
    const slug = segments[0] || "home";
    if (slug === "canvas" && segments.length > 1) {
        void loadCanvasProjectPage();
        return;
    }
    if (slug === "project" || (slug === "projects" && segments.length === 1)) {
        void loadCanvasPage();
        return;
    }
    if (slug === "projects" && segments.length > 1) {
        void workspaceRouteLoaders.projectDetail();
        return;
    }
    const load = workspaceRouteLoaders[slug as keyof typeof workspaceRouteLoaders];
    if (load) void load();
}
