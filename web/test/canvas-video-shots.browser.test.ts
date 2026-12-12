import { afterAll, beforeAll, expect, test } from "bun:test";
import { chromium, type Browser } from "playwright";

let browser: Browser;
let server: ReturnType<typeof Bun.serve>;
let extraction: Record<string, unknown>;
let interrupted: (() => void) | undefined;

beforeAll(async () => {
    const build = await Bun.build({ entrypoints: [import.meta.dir + "/fixtures/canvas-video-shots-harness.tsx"], target: "browser",
        define: { "import.meta.env": "{}", "process.env.NODE_ENV": '"production"' }, plugins: [{ name: "source-alias", setup(builder) {
            builder.onResolve({ filter: /^@\// }, args => ({ path: Bun.resolveSync("../src/" + args.path.slice(2), import.meta.dir) }));
            builder.onLoad({ filter: /\.(css|svg|png|jpe?g|gif|webp|woff2?)$/ }, () => ({ contents: "export default ''", loader: "js" }));
        } }] });
    if (!build.success) throw new Error(build.logs.join("\n"));
    const script = await build.outputs[0].text();
    server = Bun.serve({ port: 0, hostname: "127.0.0.1", async fetch(req) {
        const path = new URL(req.url).pathname;
        if (path === "/harness.js") return new Response(script, { headers: { "Content-Type": "text/javascript" } });
        if (path === "/api/video-shots/analyze") return Response.json({ code: 0, data: { durationMs: 3000, revision: "rev", cutsMs: [1000, 2000] } });
        if (path === "/api/video-shots/extract") {
            const body = await req.json() as { cutsMs: number[]; label: string };
            extraction = body;
            if (body.label === "hold") await new Promise<void>((resolve) => { interrupted = resolve; });
            const shots = [...body.cutsMs, 3000].map((endMs, i) => ({
                startMs: body.cutsMs[i-1] ?? 0, endMs, videoId: "clip-" + i, frameId: "frame-" + i,
                width: 320, height: 180, videoBytes: 10000, frameBytes: 3000, hasAudio: true,
            }));
            return Response.json({ code: 0, data: { revision: "rev", shots } });
        }
        if (path.startsWith("/api/")) return new Response(null, { status: 404 });
        return new Response('<div id="root"></div><script type="module" src="/harness.js"></script>', { headers: { "Content-Type": "text/html" } });
    } });
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined });
}, 60000);

afterAll(async () => {
    interrupted?.();
    await browser?.close();
    server?.stop(true);
});

for (const mode of ["light", "dark"]) {
    test("edit, extract and undo video shots in " + mode, async () => {
        const page = await browser.newPage();
        page.setDefaultTimeout(5000);
        page.on("pageerror", (error) => console.error(error.message));
        try {
            await page.goto(server.url.toString() + "?" + mode);
            const read = async () => JSON.parse(await page.locator("output").innerText());
            const original = await read();
            await page.getByLabel("删除切点 2").click();
            const cut = page.getByLabel("切点 1（秒）");
            await cut.fill("1.200");
            await cut.press("Tab");
            await page.getByPlaceholder("可选，如 AI 生成").fill("AI");
            await page.getByText("生成 2 个镜头和分镜表").click();
            await page.locator("button:enabled", { hasText: "undo" }).waitFor();
            expect(extraction).toEqual({ resourceId: "original", revision: "rev", cutsMs: [1200], label: "AI" });
            const created = await read();
            expect(created.nodes).toHaveLength(6);
            expect(created.nodes[0]).toEqual(original.nodes[0]);
            expect(created.connections).toHaveLength(5);
            const rows = created.nodes[1].metadata.storyboard.rows;
            expect(rows[0]).toMatchObject({ timeBeats: "00:00.000 – 00:01.200", durationSeconds: 1.2, imageNodeId: created.nodes[2].id, videoNodeId: created.nodes[3].id });
            expect(created.nodes[4].metadata.videoFrameTimeMs).toBe(2100);
            expect(created.nodes[5].metadata.videoSegmentStartMs).toBe(1200);
            await page.getByText("undo").click();
            expect(await read()).toEqual(original);
            await page.getByText("redo").click();
            expect(await read()).toEqual(created);
        } finally { await page.close(); }
    }, 16000);
}

test("cancel pending extraction leaves the graph intact", async () => {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    try {
        await page.goto(server.url.toString());
        await page.getByText("生成 3 个镜头和分镜表").waitFor();
        await page.getByPlaceholder("可选，如 AI 生成").fill("hold");
        await page.getByText("生成 3 个镜头和分镜表").click();
        await page.getByText("取消处理").click();
        interrupted?.();
        await page.locator('[role="dialog"]').waitFor({ state: "detached" });
        expect(JSON.parse(await page.locator("output").innerText()).nodes).toHaveLength(1);
    } finally { await page.close(); }
}, 16000);
