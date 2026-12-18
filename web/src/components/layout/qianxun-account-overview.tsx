import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Popover, Tabs } from "antd";
import { ArrowUpRight, LoaderCircle, RefreshCw, Wallet } from "lucide-react";
import { Link } from "react-router";
import { canResume, QianxunCheckout } from "./qianxun-checkout";
import { QianxunInvitations } from "./qianxun-invitations";

import { getBeefAPIConnection, getQianxunAccountOverview, getQianxunTopUps, loginProgressLabel, openQianxunAccountPage, type QianxunAccountPage, type QianxunTopUp } from "@/services/api/beefapi-connection";

const accountPages: { page: QianxunAccountPage; label: string }[] = [
    { page: "wallet", label: "钱包与抵扣券" },
    { page: "usage", label: "使用日志" },
    { page: "tasks", label: "任务记录" },
    { page: "transactions", label: "财务流水" },
];

const paymentMethods = new Map([
    ["cpcn_wechat_scan", "微信扫码"], ["cpcn_wechat_h5", "微信支付"],
    ["cpcn_alipay_scan", "支付宝扫码"], ["cpcn_alipay_h5", "支付宝"],
    ["cpcn_aggregate_qr", "聚合扫码"],
]);

const orderTime = new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function topUpStatus(order: QianxunTopUp) {
    switch (order.status) {
        case "success": return "支付成功";
        case "failed": return "支付失败";
        case "expired": return "已过期";
        case "pending": return Date.now() >= (order.created_at + 900) * 1000 ? "支付链接已过期" : "待支付";
        default: return "待核实";
    }
}

function TopUpHistory({ accountId, tokenId, openCheckout }: { accountId: string; tokenId: string; openCheckout: (trade: string) => void }) {
    const client = useQueryClient();
    const history = useQuery({
        queryKey: ["qianxun-account", accountId, tokenId, "topups"],
        queryFn: ({ signal }) => getQianxunTopUps(signal),
        gcTime: 0,
        retry: false,
        refetchInterval: query => query.state.data?.items.some(order => order.status === "pending" && (order.created_at + 900) * 1000 > Date.now()) ? 15_000 : false,
    });
    const orders = !history.isError && history.data?.accountId === accountId && history.data.tokenId === tokenId ? history.data.items : undefined;
    useEffect(() => {
        const refresh = () => void client.refetchQueries({ queryKey: ["qianxun-account", accountId, tokenId], type: "active" }, { cancelRefetch: false });
        window.addEventListener("focus", refresh);
        return () => window.removeEventListener("focus", refresh);
    }, [client, accountId, tokenId]);
    return <section className="mt-4 border-t border-border pt-3" aria-label="充值记录" aria-busy={history.isFetching}>
        <div className="flex items-center justify-between gap-2">
            <strong className="text-sm">充值记录</strong>
            <span className="ml-auto text-xs text-foreground/60">近 30 天 · 最近 20 笔</span>
            <Button type="text" size="small" aria-label="刷新充值记录" icon={<RefreshCw className="size-3.5" />} loading={history.isFetching} onClick={() => void history.refetch()} />
        </div>
        {history.isPending ? <p role="status" className="mt-2 text-xs">正在读取充值记录…</p>
            : !orders ? <p role="status" className="mt-2 text-xs text-foreground/70">暂时无法读取记录，请刷新后重试</p>
            : !orders.length ? <p className="mt-2 text-xs text-foreground/60">近 30 天暂无在线充值记录</p>
            : <ul className="thin-scrollbar m-0 max-h-60 list-none overflow-y-auto p-0">
                {orders.map(order => <li key={order.trade_no} className="border-b border-border py-3 text-xs last:border-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-sm tabular-nums">{formatQianxunBalance((order.amount_cents / 100).toFixed(2))}</strong>
                        <span>{paymentMethods.get(order.payment_method) ?? "在线充值"}</span>
                        <span className="ml-auto">{topUpStatus(order)}</span>
                        {topUpStatus(order) === "待支付" && canResume(order.payment_method) && <Button size="small" type="link" onClick={() => openCheckout(order.trade_no)}>继续支付</Button>}
                    </div>
                    <div className="mt-1 flex flex-wrap justify-between gap-x-3 gap-y-1 text-foreground/65">
                        <time>{orderTime.format(order.created_at * 1000)}</time>
                        <span className="select-text break-all font-mono">{order.trade_no}</span>
                    </div>
                </li>)}
            </ul>}
    </section>;
}

export function formatQianxunBalance(value: string | undefined, points = false) {
    if (!value || !/^\d+(?:\.\d+)?$/.test(value)) return "—";
    const amount = Number(value) * (points ? 100 : 1);
    if (!Number.isFinite(amount)) return "—";
    const shown = new Intl.NumberFormat("zh-CN", { minimumFractionDigits: points ? 0 : 2, maximumFractionDigits: points ? 4 : 2 }).format(amount);
    return points ? `${shown} 积分` : `￥${shown}`;
}

export function useQianxunConnection() {
    return useQuery({
        queryKey: ["qianxun-connection"],
        queryFn: ({ signal }) => getBeefAPIConnection(signal),
        refetchInterval: (query) => loginProgressLabel(query.state.data) ? 2_000 : 15_000,
        retry: false,
    });
}

/** Shared account surface for settings, the workspace and the video canvas. */
export function QianxunAccountOverview(props: { compact?: boolean }) {
    const { message } = App.useApp();
    const connection = useQianxunConnection();
    const [popoverOpen, setPopoverOpen] = useState(false);
    const [payment, setPayment] = useState<{ accountId: string; tokenId: string; trade: string }>();
    const progress = loginProgressLabel(connection.data);
    const connected = !connection.isError && Boolean(connection.data?.hasCredential && ["connected", "catalog_failed"].includes(connection.data.state));
    const account = useQuery({
        queryKey: ["qianxun-account", connection.data?.account?.id, connection.data?.tokenId],
        queryFn: ({ signal }) => getQianxunAccountOverview(signal),
        enabled: connected,
        refetchInterval: 15_000,
        retry: false,
    });
    const wallet = connected && !account.isError && account.data?.account.id === connection.data?.account?.id ? account.data?.wallet : undefined;
    const points = formatQianxunBalance(wallet?.available_cash, true);
    const vouchers = formatQianxunBalance(wallet?.voucher);
    const showHistory = connected && (!props.compact || popoverOpen);
    const accountId = connection.data?.account?.id;
    const tokenId = connection.data?.tokenId;
    const openCheckout = (trade: string) => {
        if (!connected || !accountId || !tokenId) return;
        setPopoverOpen(false);
        setPayment({ accountId, tokenId, trade });
    };
    const modal = connected && payment && payment.accountId === accountId && payment.tokenId === tokenId
        ? <QianxunCheckout {...payment} name={connection.data?.account?.display_name || connection.data?.account?.username} close={() => setPayment(undefined)} /> : null;
    const openPage = (page: QianxunAccountPage) => {
        void openQianxunAccountPage(page).catch(error => message.error(error instanceof Error ? error.message : "无法打开账户页面"));
    };
    const content = <section className="min-w-0" aria-label="千寻账户余额与记录" aria-busy={account.isFetching}>
        <div className="mb-3 flex items-center justify-between gap-4">
            <strong className="mr-auto text-sm">千寻账户</strong>
            {connected && accountId && tokenId && <Button type="primary" size="small" onClick={() => openCheckout("")}>去充值</Button>}
            <Button type="text" size="small" aria-label="刷新余额" icon={<RefreshCw className="size-3.5" />} loading={account.isFetching || connection.isFetching} onClick={() => { void connection.refetch(); if (connected) void account.refetch(); }} />
        </div>
        {connected ? <>
            {account.isError ? <p className="mb-3 text-sm text-foreground/65" role="status">{account.error instanceof Error ? account.error.message : "余额暂不可用，请重试"}</p> : null}
            <dl className="grid grid-cols-2 gap-4">
                <div className="min-w-0"><dt className="text-xs text-foreground/60">积分余额</dt><dd className="mt-1 break-words text-lg font-semibold tabular-nums">{points}</dd></div>
                <div className="min-w-0"><dt className="text-xs text-foreground/60">抵扣券余额</dt><dd className="mt-1 break-words text-lg font-semibold tabular-nums">{vouchers}</dd></div>
            </dl>
        </> : <Link className="text-sm text-primary underline underline-offset-4" to="/settings?section=account">{progress ? `${progress}，查看登录进度` : "登录千寻账号后查看余额"}</Link>}
        <nav className="mt-4 grid grid-cols-2 gap-2" aria-label="账户记录">
            {accountPages.map(item => <Button key={item.page} className="!h-auto !min-h-8 !whitespace-normal" onClick={() => openPage(item.page)}>{item.label}<ArrowUpRight className="size-3.5 shrink-0" /></Button>)}
        </nav>
        {connected && <p className="mt-3 mb-0 text-xs leading-5 text-foreground/70">扫码付款后，余额与充值记录会自动更新。</p>}
        {showHistory && accountId && tokenId ? <TopUpHistory accountId={accountId} tokenId={tokenId} openCheckout={openCheckout} /> : null}
    </section>;
    if (!props.compact) {
        if (!connected || !accountId || !tokenId) return null;
        const user = connection.data?.account;
        return <div className="settings-section mb-4 p-4">
            <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-foreground/10 text-base font-semibold" aria-hidden="true">{Array.from(user?.display_name || user?.username || "千")[0]}</span>
                <div className="min-w-0">
                    <strong className="block truncate">{user?.display_name || user?.username || "千寻用户"}</strong>
                    <span className="select-text text-xs text-foreground/60">ID {accountId}</span>
                </div>
            </div>
            <Tabs key={accountId + ":" + tokenId} destroyOnHidden items={[
                { key: "wallet", label: "我的钱包", children: content },
                { key: "invitations", label: "邀请推广", children: <QianxunInvitations accountId={accountId} tokenId={tokenId} /> },
            ]} />
            {modal}
        </div>;
    }
    return <><Popover open={popoverOpen} trigger="click" placement="bottomRight" onOpenChange={setPopoverOpen} content={<div className="max-h-[70vh] w-80 max-w-[calc(100vw-3rem)] overflow-y-auto">{content}</div>}>
        <Button size="small" className="!h-8 !max-w-[22rem]" aria-label={progress || "千寻账户余额与记录"} icon={progress ? <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" /> : <Wallet className="size-4 shrink-0" />}>
            <span className="max-w-60 truncate text-xs">{progress || (wallet ? `${points} · 抵扣券 ${vouchers}` : "账户余额与记录")}</span>
        </Button>
    </Popover>{modal}</>;
}
