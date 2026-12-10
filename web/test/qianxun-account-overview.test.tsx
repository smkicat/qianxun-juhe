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
    const html = render();
    for (const text of ["积分余额", "153 积分", "抵扣券余额", "￥7.92", "使用日志", "任务记录", "财务流水", "充值与抵扣券"]) expect(html).toContain(text);
    client.setQueryData(["qianxun-account", "42", "9"], { account: { id: "43" }, wallet: { enabled: true, available_cash: "1.53", voucher: "7.92" } });
    expect(render()).not.toContain("153 积分");
    client.setQueryData(["qianxun-connection"], { state: "disconnected", hasCredential: false });
    const disconnected = render();
    expect(disconnected).toContain("登录千寻账号后查看余额");
    expect(disconnected).not.toContain("￥7.92");
    client.clear();
});
