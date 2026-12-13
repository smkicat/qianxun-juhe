import { createRoot } from "react-dom/client";
import { App, ConfigProvider, theme } from "antd";
import { WorkspaceSidebarUpdate } from "../../src/components/layout/workspace-sidebar-update";

const params = new URLSearchParams(location.search);
const dark = params.has("dark");
if (dark) document.documentElement.classList.add("dark");
Object.assign(window, { openedLogs: 0, exported: 0, go: { main: { DesktopApp: {
    ...(params.has("release") ? {
        CheckForUpdate: async () => {
            const fixture = window as any;
            fixture.checks = (fixture.checks ?? 0) + 1;
            if (fixture.checks === 2) await new Promise(resolve => { fixture.finishCheck = resolve; });
            if (fixture.checks === 3) throw new Error("offline");
            return fixture.checks < 4 ? { status: "idle", currentVersion: "v0.3.14" } : {
                status: "available", currentVersion: "v0.3.14", latestVersion: "v0.3.15",
                releaseNotes: "### 时间线\n- 改进字幕", totalBytes: 2097152,
            };
        },
        OpenRelease: async (version: string, download: boolean) => {
            (window as any).openedRelease = { version, download };
        },
    } : {}),
    OpenUpdateLogDirectory: async () => {
        if (params.has("open-fails")) throw new Error("fixture");
        (window as any).openedLogs++;
    },
} } } });
createRoot(document.getElementById("root")!).render(
    <ConfigProvider theme={{ algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm }}>
        <App><aside style={{ width: params.has("collapsed") ? 56 : 220, margin: 16 }}>
            <WorkspaceSidebarUpdate collapsed={params.has("collapsed")} />
        </aside></App>
    </ConfigProvider>,
);
