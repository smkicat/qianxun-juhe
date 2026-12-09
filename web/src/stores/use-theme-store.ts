import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemeName = "light" | "dark";

export function normalizeTheme(value: unknown, fallback: ThemeName = "dark"): ThemeName {
    return value === "light" || value === "dark" ? value : fallback;
}

type ThemeStore = {
    theme: ThemeName;
    setTheme: (theme?: string) => void;
};

export const useThemeStore = create<ThemeStore>()(
    persist(
        (set) => ({
            theme: "light",
            setTheme: (theme) => set({ theme: normalizeTheme(theme, "light") }),
        }),
        {
            name: "infinite-canvas:theme_store",
            // 持久化恢复校验：没有偏好或非法值使用工作台默认浅色，
            // 避免 canvasThemes[非法值] = undefined 触发 "reading 'node'" 崩溃
            merge: (persisted, current) => ({ ...current, theme: normalizeTheme((persisted as Partial<ThemeStore> | null)?.theme, "light") }),
        },
    ),
);
