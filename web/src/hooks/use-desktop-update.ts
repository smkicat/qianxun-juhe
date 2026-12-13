import { useEffect, useState } from "react";
import { getDesktopAppBinding } from "@/services/desktop-runtime";

import { DESKTOP_UPDATE_CHECK_INTERVAL_MS, getSharedDesktopUpdateController, type DesktopUpdateController, type DesktopUpdateSnapshot } from "@/services/desktop-update";

export function useDesktopUpdateBootstrap(controller: DesktopUpdateController = getSharedDesktopUpdateController()) {
    useEffect(() => {
        void controller.start();
        const id = window.setInterval(() => void controller.check(), DESKTOP_UPDATE_CHECK_INTERVAL_MS);
        return () => window.clearInterval(id);
    }, [controller]);
}

export function useDesktopUpdate(controller: DesktopUpdateController = getSharedDesktopUpdateController()) {
    const [snapshot, setSnapshot] = useState<DesktopUpdateSnapshot>(() => controller.getSnapshot());

    useEffect(() => {
        const unsubscribe = controller.subscribe(setSnapshot);
        void controller.start();
        return unsubscribe;
    }, [controller]);

    return {
        snapshot,
        state: snapshot.state,
        persistBusy: snapshot.persistBusy,
        actionBusy: snapshot.actionBusy,
        canForceInstall: snapshot.canForceInstall,
        runtime: snapshot.runtime,
        check: controller.check,
        openRelease: async (download: boolean) => {
            const open = getDesktopAppBinding()?.OpenRelease;
            if (!open) throw new Error("当前版本不支持打开发布页");
            await open(snapshot.state.latestVersion, download);
        },
        download: controller.download,
        install: controller.install,
        forceInstall: controller.forceInstall,
        downloadAndInstall: controller.downloadAndInstall,
        retry: controller.retry,
    };
}
