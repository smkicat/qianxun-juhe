// Keep React's existing native contract. Never advertise unimplemented calls.
(() => {
    if (window !== window.top || location.origin !== "http://mygo.localhost") return;
    const desktop = {};
    for (const name of [
        "RuntimeConfig", "StorageSettings", "SaveOwnedMedia", "SaveOwnedArtifact",
        "DepthComponentStatus", "DownloadDepthComponents", "PauseDepthComponentDownload",
        "ReferenceStorageSettings", "SaveReferenceStorage", "TestReferenceStorage", "UploadReferenceMedia",
    ]) {
        desktop[name] = (...args) => window.mygo.call("DesktopApp." + name, ...args);
    }
    window.go = { main: { DesktopApp: desktop } };
    // AppProviders owns both the workspace and independent canvas theme.
    window.runtime = {
        WindowSetLightTheme: () => window.mygo.call("DesktopApp.SetDarkTheme", false),
        WindowSetDarkTheme: () => window.mygo.call("DesktopApp.SetDarkTheme", true),
    };
})();
