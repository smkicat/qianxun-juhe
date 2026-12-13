import { bootstrapAppearance } from "@/services/appearance-bootstrap";
import { bootstrapDesktopRuntime } from "@/services/desktop-runtime";
import { hydrateLocalCanvasProjectsFromBackend } from "@/services/local-workspace-repository";
import { useCanvasStore } from "@/stores/canvas/use-canvas-store";

export async function startApplication() {
    await bootstrapDesktopRuntime();
    // 浏览器缓存晚于后端读入完成时，会用旧连接数组盖掉刚合并的画布。
    await useCanvasStore.persist.rehydrate();
    // A dedicated editor loads its own durable document after claiming it.
    // Opening one canvas should not fetch every other canvas in the library.
    const directCanvas = typeof window !== "undefined" && window.go?.main?.DesktopApp?.ClaimCanvas && window.location.hash.startsWith("#/canvas/");
    if (!directCanvas) await hydrateLocalCanvasProjectsFromBackend({ recentOnly: true });
    await bootstrapAppearance().catch(() => console.warn("外观初始化未完成，继续打开工作区"));
    await import("./application");
}
