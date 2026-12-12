import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App, ConfigProvider } from "antd";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { ChannelSettingsPane } from "../../src/pages/settings/channel-settings-pane";
import { createModelChannel, defaultConfig, useConfigStore } from "../../src/stores/use-config-store";

const channel = createModelChannel({ id: "beefapi", pinned: true, presetVersion: 1 });
useConfigStore.setState({ config: { ...defaultConfig, channels: [channel] } });

createRoot(document.getElementById("root")!).render(
    <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
            <ConfigProvider theme={{ token: { motion: false } }}>
                <App><ChannelSettingsPane accountOnly /></App>
            </ConfigProvider>
        </QueryClientProvider>
    </MemoryRouter>,
);
