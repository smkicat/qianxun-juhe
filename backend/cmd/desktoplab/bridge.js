// Keep React's existing native contract. Never advertise unimplemented calls.
(() => {
    if (window !== window.top || location.origin !== "http://mygo.localhost") return;
    const desktop = {};
    for (const name of [
        "RuntimeConfig", "StorageSettings", "SaveOwnedMedia", "SaveOwnedArtifact", "SaveTimelinePackage", "SaveTimelineSubtitles",
        "OpenCanvasWindow", "SetCanvasTitle",
        "CheckForUpdate", "OpenRelease",
        "BeginCanvasRemoval", "EndCanvasRemoval",
        "DepthComponentStatus", "DownloadDepthComponents", "PauseDepthComponentDownload",
        "ReferenceStorageSettings", "SaveReferenceStorage", "TestReferenceStorage", "UploadReferenceMedia",
    ]) {
        desktop[name] = (...args) => window.mygo.call("DesktopApp." + name, ...args);
    }
    // Keep route changes ordered across quick navigation and React remounts.
    let route = Promise.resolve();
    for (const method of ["ClaimCanvas", "ReleaseCanvas"]) {
        desktop[method] = id => {
            const next = route.then(() => window.mygo.call("DesktopApp." + method, id));
            route = next.catch(() => {});
            return next;
        };
    }
    window.go = { main: { DesktopApp: desktop } };
    // AppProviders owns both the workspace and independent canvas theme.
    window.runtime = {
        WindowSetLightTheme: () => window.mygo.call("DesktopApp.SetDarkTheme", false),
        WindowSetDarkTheme: () => window.mygo.call("DesktopApp.SetDarkTheme", true),
    };
})();
