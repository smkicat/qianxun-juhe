import { afterAll, beforeAll, expect, test } from "bun:test";
import { chromium, type Browser } from "playwright";

let browser: Browser;
let script: string;

beforeAll(async () => {
    const build = await Bun.build({ entrypoints: [import.meta.dir + "/fixtures/canvas-video-edits-harness.tsx"], target: "browser",
        define: { "import.meta.env": "{}", "process.env.NODE_ENV": '"production"' }, plugins: [{ name: "source-alias", setup(builder) {
            builder.onResolve({ filter: /^@\// }, args => ({ path: Bun.resolveSync("../src/" + args.path.slice(2), import.meta.dir) }));
            builder.onLoad({ filter: /[/\\]services[/\\]project-asset-sync\.ts$/ }, () => ({
                contents: 'export function hydrateBackendGeneratedOutputs() { throw Error("Unexpected generation"); } export async function ensureCanvasNodeAsset({ node }) { return { confirmed: true, assetId: "asset-" + node.id }; }', loader: "js",
            }));
            builder.onLoad({ filter: /\.(css|svg|png|jpe?g|gif|webp|woff2?)$/ }, () => ({ contents: "export default ''", loader: "js" }));
        } }] });
    if (!build.success) throw new Error(build.logs.join("\n"));
    script = await build.outputs[0].text();
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined });
}, 60000);
afterAll(async () => { await browser?.close(); });

for (const mode of ["trim", "crop", "cover", "mosaic", "repair", "wrongSize", "cancelCover", "regionFailure", "frames", "separate", "cancel", "switch", "replace", "incomplete", "original", "ready", "missing"]) {
    test("desktop video edit " + mode, async () => {
        const page = await browser.newPage();
        page.setDefaultTimeout(5000);
        const requests: string[] = [];
        const delayed = ["cancel", "switch", "replace", "cancelCover"].includes(mode);
        const operation = ["wrongSize", "cancelCover", "regionFailure"].includes(mode) ? "cover" : delayed ? "trim" : mode === "incomplete" ? "separate" : mode;
        const regions = ["cover", "mosaic", "repair"].includes(operation);
        let resume: () => void;
        const wait = new Promise<void>((resolve) => { resume = resolve; });
        let body: Record<string, unknown> = {};
        page.on("pageerror", (error) => console.error(error.message));
        await page.route("**/*", async (route) => {
            const path = new URL(route.request().url()).pathname;
            if (path === "/") return route.fulfill({ contentType: "text/html", body: '<div id="root"></div><script>window.go={main:{DesktopApp:{RuntimeConfig(){}}}}</script><script type="module" src="/test.js"></script>' });
            if (path === "/test.js") return route.fulfill({ contentType: "text/javascript", body: script });
            requests.push(path);
            if (path === "/api/resources/original") {
                return route.fulfill({ json: { code: 0, data: { resource: { id: "original", playbackStatus: mode === "original" ? "none" : "ready" } } } });
            }
            if (path === "/api/resources/original/file" && route.request().headers().range === "bytes=0-0") {
                return route.fulfill({ status: 206, contentType: "video/mp4", headers: { etag: mode === "ready" ? '"video:pb"' : '"original"' }, body: "x" });
            }
            if (path !== "/api/video-edits") return route.abort();
            body = route.request().postDataJSON();
            if (mode === "regionFailure") return route.fulfill({ status: 422, json: { code: 422, message: "选区超出原画面" } });
            if (delayed) await wait;
            const video = { kind: "video", id: "clip", width: 100, height: 70, mimeType: "video/mp4", size: 2400, durationMs: 1000, hasAudio: operation !== "separate" };
            if (regions && mode !== "wrongSize") Object.assign(video, { width: 320, height: 180, durationMs: 3000 });
            const frame = { ...video, kind: "image", id: "still", mimeType: "image/png", timeMs: 2999 };
            const audio = { kind: "audio", id: "music", mimeType: "audio/wave", size: 120, durationMs: 3000, hasAudio: true };
            const outputs = operation === "frames" ? [frame] : mode === "separate" ? [video, audio] : [video];
            await route.fulfill({ json: { code: 0, data: { outputs } } });
        });
        try {
            await page.goto("http://mygo.localhost/");
            const read = async () => JSON.parse(await page.locator("output").innerText());
            const original = await read();
            if (["original", "ready", "missing"].includes(mode)) {
                await page.getByRole("button", { name: "playback", exact: true }).click();
                await page.waitForFunction(() => document.getElementById("playback")?.textContent !== "null");
                const playback = JSON.parse(await page.locator("#playback").innerText());
                expect(playback).toEqual(mode === "ready"
                    ? { url: "/api/resources/original/file?variant=playback", compatible: true }
                    : "/api/resources/original/file");
                expect(requests.filter((path) => path.startsWith("/api/"))).toEqual(mode === "original"
                    ? ["/api/resources/original"] : ["/api/resources/original", "/api/resources/original/file"]);
                return;
            }
            const pending = page.waitForRequest("**/api/video-edits");
            await page.getByRole("button", { name: operation, exact: true }).click();
            await pending;
            if (delayed) {
                await page.getByRole("button", { name: mode.startsWith("cancel") ? "取消处理" : mode, exact: true }).click();
                if (mode !== "replace") await page.locator('output[data-finished="true"]').waitFor();
                resume!();
            }
            await page.locator('output[data-finished="true"]').waitFor();
            const state = await read();
            expect(requests.filter((path) => path.startsWith("/api/"))).toEqual(["/api/video-edits"]);
            expect(body).toMatchObject({ resourceId: "original", operation });
            expect(state.preview).toBe("/api/resources/original/file?variant=playback");
            if (delayed || ["incomplete", "wrongSize", "regionFailure"].includes(mode)) {
                expect(state.nodes).toHaveLength(1);
                expect(state.links).toEqual([]);
                if (["replace", "incomplete", "wrongSize", "regionFailure"].includes(mode)) expect(state.status.error).toBe(true);
                else expect(state.status.detail).toContain("取消");
                return;
            }
            expect(state.nodes[0]).toEqual(original.nodes[0]);
            expect(state.nodes).toHaveLength(mode === "separate" ? 3 : 2);
            expect(state.links).toHaveLength(state.nodes.length - 1);
            const result = state.nodes[1].metadata;
            expect(result.assetId).toBe("asset-" + state.nodes[1].id);
            if (mode === "trim") {
                expect(body).toEqual({ operation, resourceId: "original", startMs: 500, endMs: 1500 });
                expect(result).toMatchObject({ videoTrimStartMs: 500, videoTrimEndMs: 1500, videoTrimSourceNodeId: "source" });
            } else if (mode === "crop") {
                expect(body.crop).toEqual({ x: 0, y: 2, width: 100, height: 70 });
                expect(result.videoCrop).toEqual(body.crop);
            } else if (regions) {
                const edit = { operation, regions: [{ x: 31, y: 13, width: 72, height: 21 }, { x: 132, y: 71, width: 52, height: 31 }], sourceWidth: 320, sourceHeight: 180 };
                expect(body).toEqual({ resourceId: "original", ...edit });
                expect(result.videoRegionEdit).toEqual({ ...edit, sourceNodeId: "source" });
                expect(result.videoCrop).toBeUndefined();
                expect(result.storageKey).toEqual("resource:clip");
            } else if (mode === "frames") {
                expect(body.timesMs).toEqual([2999]);
                expect(result).toMatchObject({ videoFrameTimeMs: 2999, storageKey: "resource:still" });
            } else {
                expect(result.hasAudio).toBe(false);
                expect(state.nodes[2].metadata).toMatchObject({ audioExtractSourceNodeId: "source", storageKey: "resource:music" });
            }
        } finally { resume!(); await page.close(); }
    }, 15000);
}
