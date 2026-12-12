import { useQuery } from "@tanstack/react-query";
import { App, Button, Popover } from "antd";
import { ArrowUpRight, LoaderCircle, RefreshCw, Wallet } from "lucide-react";
import { Link } from "react-router";

import { getBeefAPIConnection, getQianxunAccountOverview, loginProgressLabel, openQianxunAccountPage, type QianxunAccountPage } from "@/services/api/beefapi-connection";

const accountPages: { page: QianxunAccountPage; label: string }[] = [
    { page: "wallet", label: "充值与抵扣券" },
    { page: "usage", label: "使用日志" },
    { page: "tasks", label: "任务记录" },
    { page: "transactions", label: "财务流水" },
];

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
    const progress = loginProgressLabel(connection.data);
    const connected = Boolean(connection.data?.hasCredential && ["connected", "catalog_failed"].includes(connection.data.state));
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
    const content = <section className="min-w-0" aria-label="千寻账户余额与记录" aria-busy={account.isFetching}>
        <div className="mb-3 flex items-center justify-between gap-4">
            <strong className="text-sm">千寻账户</strong>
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
            {accountPages.map(item => <Button key={item.page} className="!h-auto !min-h-8 !whitespace-normal" onClick={() => { void openQianxunAccountPage(item.page).catch(error => message.error(error instanceof Error ? error.message : "无法打开账户页面")); }}>{item.label}<ArrowUpRight className="size-3.5 shrink-0" /></Button>)}
        </nav>
        <p className="mt-3 mb-0 text-xs leading-5 text-foreground/70">记录在浏览器打开，请登录对应的千寻账号。第三方渠道的用量与费用请到其平台查看。</p>
    </section>;
    if (!props.compact) return <div className="settings-section mb-4 p-4">{content}</div>;
    return <Popover trigger="click" placement="bottomRight" content={<div className="w-80 max-w-[calc(100vw-3rem)]">{content}</div>}>
        <Button size="small" className="!h-8 !max-w-[22rem]" aria-label={progress || "千寻账户余额与记录"} icon={progress ? <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" /> : <Wallet className="size-4 shrink-0" />}>
            <span className="max-w-60 truncate text-xs">{progress || (wallet ? `${points} · 抵扣券 ${vouchers}` : "账户余额与记录")}</span>
        </Button>
    </Popover>;
}
