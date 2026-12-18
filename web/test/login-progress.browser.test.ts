import { expect, test } from "bun:test";
import { chromium } from "playwright";
import type { BeefAPIConnectionSummary } from "../src/services/api/beefapi-connection";

test("account screen reports opening, cancellation, expiry, rejection and successful authorization", async () => {
    const build = await Bun.build({
        entrypoints: [import.meta.dir + "/fixtures/login-progress-harness.tsx"],
        target: "browser",
        // Bun does not implement Vite's lazy model-icon glob.
        banner: "import.meta.glob = () => ({});",
        define: { "import.meta.env": "{}", "process.env.NODE_ENV": '"production"', __APP_VERSION__: '"test"' },
        plugins: [{
            name: "app-alias",
            setup(builder) {
                builder.onResolve({ filter: /^@\// }, (args) => ({ path: Bun.resolveSync("../src/" + args.path.slice(2), import.meta.dir) }));
            },
        }],
    });
    if (!build.success) throw new Error(build.logs.join("\n"));
    const script = await build.outputs.find((file) => file.kind === "entry-point")!.text();
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    let connection: BeefAPIConnectionSummary = { state: "disconnected", hasCredential: false };
    let starts = 0;
    let checkoutPage = "";
    let creates = 0;
    let historyReads = 0;
    const opening = Promise.withResolvers<void>();
    const verificationUri = "https://example.invalid/desktop-auth";
    const account = { id: "test-account", display_name: "本地测试" };
    await page.route("**/*", async (route) => {
        const { pathname } = new URL(route.request().url());
        if (pathname === "/") return route.fulfill({ contentType: "text/html; charset=utf-8", body: '<div id="root"></div><script type="module" src="/app.js"></script>' });
        if (pathname === "/app.js") return route.fulfill({ contentType: "text/javascript; charset=utf-8", body: script });
        if (pathname === "/api/beefapi/connection/start") {
            starts++;
            connection = { state: "connecting", hasCredential: false };
            await opening.promise;
            connection = { state: "pending", verificationUri, hasCredential: false };
        }
        if (pathname === "/api/beefapi/connection/cancel") connection = { state: "cancelled", hasCredential: false };
        if (pathname === "/api/beefapi/connection/disconnect") connection = { state: "disconnected", hasCredential: false };
        if (pathname === "/api/beefapi/connection/open-account") {
            checkoutPage = route.request().postDataJSON().page;
            return route.fulfill({ json: { code: 0, data: { opened: true } } });
        }
        if (pathname === "/api/beefapi/checkout") {
            const input = route.request().postDataJSON();
            if (input.action === "create") {
                creates++;
                expect(input.amount_cents).toBe(100);
                expect(input.payment_method).toBe("cpcn_alipay_scan");
            }
            const data = input.action === "methods" ? { methods: ["cpcn_wechat_scan", "cpcn_alipay_scan"] }
                : { trade_no: "TYL0000000000000000000000000002", amount_cents: 100, created_at: Math.floor(Date.now()/1000), payment_method: "cpcn_alipay_scan", status: input.action === "reconcile" ? "success" : "pending", checkout: { qr_code: "https://qr.alipay.com/example" } };
            return route.fulfill({ json: { code: 0, data } });
        }
        if (pathname === "/api/beefapi/invitations") {
            return route.fulfill({ json: { code: 0, data: {
                accountId: account.id, tokenId: "9", link: "https://example.invalid/sign-up?aff=TEST2026",
                campaign: { active: true, managed: true, inviter: 7, invitee: 8, days: 0, ends: 0 },
                stats: { code: "TEST2026", blocked: false, totals: { count: 1, issued: 0, review: 1, pending: 0 },
                    balance: { face: "0", remaining: "0", frozen: "0", used: "0" } },
                records: { total: 1, items: [{ id: 1, status: "review", incoming: false, invitee_name: "林**", created_at: 1700000000 }] },
            } } });
        }
        if (pathname === "/api/beefapi/topups") {
            historyReads++;
            if (historyReads === 1) return route.fulfill({ status: 503, json: { code: 503, msg: "暂不可用" } });
            const order = { trade_no: "TYL0000000000000000000000000001", amount_cents: 1010, payment_method: "cpcn_alipay_scan", created_at: Math.floor(Date.now()/1000), status: historyReads === 2 ? "pending" : "success" };
            return route.fulfill({ json: { code: 0, data: { accountId: account.id, tokenId: "9", items: [order] } } });
        }
        if (pathname.startsWith("/api/beefapi/connection")) return route.fulfill({ json: { code: 0, data: connection } });
        if (pathname === "/api/beefapi/account") return route.fulfill({ json: { code: 0, data: { account, wallet: {} } } });
        if (pathname === "/api/workspace/model-config") {
            const config = { channels: [{ id: "beefapi", pinned: true, presetVersion: 1, models: [] }] };
            return route.fulfill({ json: { code: 0, data: { config, revision: 1 } } });
        }
        await route.abort();
    });
    try {
        await page.goto("http://localhost/");
        page.setDefaultTimeout(8000);
        const button = (name: string) => page.getByRole("button", { name, exact: true });
        const status = (text: string) => page.getByRole("status").filter({ hasText: text }).first().waitFor({ timeout: 8000 });
        await button("登录千寻账号").click();
        await status("正在打开登录页面");
        expect(await button("登录千寻账号").count()).toBe(0);
        opening.resolve();
        await status("等待浏览器授权");
        expect(await page.getByLabel("登录授权链接").inputValue()).toBe(verificationUri);
        await page.getByRole("button", { name: /^取\s*消$/ }).click();
        await button("重新连接").waitFor();
        expect(await page.getByText("已取消本次连接").count()).toBe(1);
        expect(await page.getByLabel("登录授权链接").count()).toBe(0);
        await button("重新连接").click();
        await status("等待浏览器授权");
        connection = { state: "expired", hasCredential: false };
        await button("重新连接").waitFor();
        expect(await page.getByText("授权已过期，请重新连接").count()).toBe(1);
        expect(await button("复制登录链接").count()).toBe(0);
        await button("重新连接").click();
        await status("等待浏览器授权");
        connection = { state: "rejected", hasCredential: false, verificationUri };
        await button("重新连接").waitFor();
        expect(await page.getByText("授权被拒绝").count()).toBe(1);
        expect(await page.getByLabel("登录授权链接").count()).toBe(0);
        await button("重新连接").click();
        await status("等待浏览器授权");
        connection = { state: "pending", hasCredential: true, verificationUri };
        await status("正在完成登录");
        expect(await page.getByLabel("登录授权链接").count()).toBe(0);
        expect(historyReads).toBe(0);
        connection = { state: "connected", hasCredential: true, account, tokenId: "9" };
        await button("退出登录").waitFor();
        expect(await button("打开千寻账户").count()).toBe(0);
        await status("暂时无法读取记录");
        await button("刷新充值记录").click();
        await page.getByText("待支付", { exact: true }).waitFor();
        expect(await page.getByText("￥10.10", { exact: true }).count()).toBe(1);
        await button("去充值").click();
        const dialog = page.getByRole("dialog");
        await button("微信支付").waitFor();
        expect(await button("微信支付").getAttribute("aria-pressed")).toBe("true");
        await button("支付宝").click();
        expect(await button("微信支付").getAttribute("aria-pressed")).toBe("false");
        expect(await button("支付宝").getAttribute("aria-pressed")).toBe("true");
        await page.locator("#checkout-amount").fill("0.01");
        expect(await dialog.locator('[aria-pressed="true"]').count()).toBe(1);
        expect(await button("生成付款码").isDisabled()).toBe(true);
        await page.locator("#checkout-amount").fill("1");
        expect(await button("￥1").getAttribute("aria-pressed")).toBe("true");
        expect(creates).toBe(0);
        await button("生成付款码").click();
        await dialog.locator(".ant-qrcode svg, svg.ant-qrcode").first().waitFor();
        await button("我已支付，查询结果").click();
        await dialog.getByText("支付成功", { exact: true }).waitFor();
        expect(creates).toBe(1);
        expect(checkoutPage).toBe("");
        await dialog.getByRole("button", { name: /完\s*成/ }).click();
        await page.evaluate(() => window.dispatchEvent(new Event("focus")));
        await page.getByText("支付成功", { exact: true }).waitFor();
        await page.getByRole("tab", { name: "邀请推广" }).click();
        await page.getByText("TEST2026", { exact: true }).waitFor();
        await page.getByText("邀请好友 · 林**").waitFor();
        await page.getByText("你得 ￥7.00，好友得 ￥8.00").waitFor();
        await button("复制邀请码").click();
        await button("复制推广链接").click();
        await button("生成分享海报").click();
        await dialog.getByAltText("邀请好友海报").waitFor();
        expect(await dialog.getByAltText("邀请好友海报").evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
        await page.keyboard.press("Escape");
        await dialog.waitFor({state:"hidden"});
        expect(checkoutPage).toBe("");
        await button("退出登录").click();
        await page.getByText("TEST2026", { exact: true }).waitFor({ state: "hidden" });
        await page.getByLabel("充值记录", { exact: true }).waitFor({ state: "hidden" });
        expect(await page.getByText("￥10.10", { exact: true }).count()).toBe(0);
        expect(starts).toBe(4);
        expect(errors).toEqual([]);
    } finally {
        opening.resolve();
        await browser.close();
    }
}, 60000);
