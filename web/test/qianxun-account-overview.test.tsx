import { expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "antd";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";

import { QianxunAccountOverview, formatQianxunBalance } from "../src/components/layout/qianxun-account-overview";

test("balances distinguish points and CNY vouchers, preserving zero and unavailable data", () => {
    expect(formatQianxunBalance("1.53", true)).toBe("153 积分");
    expect(formatQianxunBalance("7.92")).toBe("￥7.92");
    expect(formatQianxunBalance("0.00", true)).toBe("0 积分");
    expect(formatQianxunBalance("0.00")).toBe("￥0.00");
    for (const value of [undefined, "", "invalid", "Infinity", "-1"]) expect(formatQianxunBalance(value)).toBe("—");
});

test("account panels show matching account balances and offer all four record destinations", () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    client.setQueryData(["qianxun-connection"], { state: "connected", hasCredential: true, account: { id: "42" }, tokenId: "9" });
    client.setQueryData(["qianxun-account", "42", "9"], { account: { id: "42" }, wallet: { enabled: true, available_cash: "1.53", voucher: "7.92" } });
    const render = () => renderToStaticMarkup(<QueryClientProvider client={client}><App><MemoryRouter><QianxunAccountOverview /></MemoryRouter></App></QueryClientProvider>);
    const orders = ["qianxun-account", "42", "9", "topups"];
    const item = { trade_no: "TYL0000000000000000000000000001", amount_cents: 1205, created_at: 1700000000, payment_method: "cpcn_wechat_scan", status: "success" };
    client.setQueryData(orders, { accountId: "42", tokenId: "9", items: [item] });
    const html = render();
    for (const text of ["积分余额", "153 积分", "抵扣券余额", "￥7.92", "使用日志", "任务记录", "财务流水", "钱包与抵扣券", "去充值", "充值记录", "微信扫码", "支付成功", "￥12.05", item.trade_no]) expect(html).toContain(text);
    client.setQueryData(orders, { accountId: "42", tokenId: "9", items: [{ ...item, status: "pending" }] });
    expect(render()).toContain("支付链接已过期");
    client.setQueryData(orders, { accountId: "42", tokenId: "9", items: [] });
    expect(render()).toContain("近 30 天暂无在线充值记录");
    client.setQueryData(orders, { accountId: "42", tokenId: "10", items: [item] });
    expect(render()).not.toContain(item.trade_no);
    client.setQueryData(orders, { accountId: "43", tokenId: "9", items: [item] });
    expect(render()).not.toContain(item.trade_no);
    client.setQueryData(["qianxun-account", "42", "9"], { account: { id: "43" }, wallet: { enabled: true, available_cash: "1.53", voucher: "7.92" } });
    expect(render()).not.toContain("153 积分");
    client.setQueryData(["qianxun-connection"], { state: "disconnected", hasCredential: false });
    const disconnected = render();
    expect(disconnected).toContain("登录千寻账号后查看余额");
    expect(disconnected).not.toContain("￥7.92");
    expect(disconnected).not.toContain("刷新充值记录");
    client.clear();
});
