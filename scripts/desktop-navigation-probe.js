// Disposable WebView2 measurement. Send only timings and a hit-test result.
(async () => {
    if (window !== window.top) return;
    const row = id => document.querySelector('a[data-nav-id="' + id + '"]');
    const now = () => Math.round(performance.now());
    const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
    const waitFor = selector => new Promise((resolve, reject) => {
        if (document.querySelector(selector)) return resolve();
        const observer = new MutationObserver(() => {
            if (!document.querySelector(selector)) return;
            observer.disconnect();
            clearTimeout(timer);
            resolve();
        });
        const timer = setTimeout(() => {
            observer.disconnect();
            reject(new Error("timeout"));
        }, 25000);
        observer.observe(document, { subtree: true, childList: true, attributes: true });
    });
    const measurements = [];
    let step = "home";
    try {
        await waitFor(".beeftv-home");
        await waitFor('a[data-nav-id="canvas"]');
        const navigation = performance.getEntriesByType("navigation")[0];
        await window.navMark("home " + Math.round(navigation.domInteractive) + " " + now());
        // Allow first-run effects to appear. Neither pause contributes to a click time.
        await delay(300);
        for (const id of ["canvas", "home", "canvas", "home", "canvas", "home", "canvas"]) {
            step = id;
            const link = row(id);
            const rect = link.getBoundingClientRect();
            const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
            if (hit?.closest("a") !== link) {
                await window.navMark("blocked " + id + (hit?.closest(".ant-modal-wrap") ? " modal" : " other"));
                return;
            }
            const start = now();
            hit.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
            hit.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
            await waitFor(id === "canvas" ? ".lib-tv-project-page" : ".beeftv-home");
            measurements.push(id + "=" + (now() - start));
            if (link.getAttribute("aria-current") !== "page") throw new Error("selection");
            await delay(65);
        }
        await window.navMark("ok " + measurements.join(" "));
    } catch {
        await window.navMark("failed " + step);
    }
})();
