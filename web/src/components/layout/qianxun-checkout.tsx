import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button, Input, QRCode, Spin } from "antd";
import { CheckCircle2 } from "lucide-react";

import { AppModal } from "@/components/ui/product/app-modal";
import { checkout, type CheckoutAction, type CheckoutOrder } from "@/services/api/beefapi-connection";

const names = new Map([
    ["cpcn_wechat_scan", "微信支付"],
    ["cpcn_alipay_scan", "支付宝"],
    ["cpcn_aggregate_qr", "聚合扫码"],
]);

export function canResume(method: string) {
    return names.has(method);
}

function paymentID() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    return Array.from(bytes, (v, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + v.toString(16).padStart(2, "0")).join("");
}

type Props = { accountId: string; tokenId: string; name?: string; trade: string; close: () => void };

export function QianxunCheckout({ accountId, tokenId, name, trade, close }: Props) {
    const client = useQueryClient();
    const [request, setRequest] = useState<CheckoutAction>(trade ? { action: "status", trade_no: trade } : { action: "methods" });
    const [methods, setMethods] = useState<string[]>([]);
    const [method, setMethod] = useState("");
    const [amount, setAmount] = useState("10");
    const [order, setOrder] = useState<CheckoutOrder>();
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState("");
    const [now, setNow] = useState(() => Date.now());
    const cents = /^\d{1,5}(?:\.\d{1,2})?$/.test(amount) ? Math.round(Number(amount) * 100) : 0;
    const valid = cents >= 100 && cents <= 1_000_000;
    const seconds = order ? Math.max(0, order.created_at + 900 - Math.floor(now / 1000)) : 0;
    const pending = order?.status === "pending";
    const live = pending && seconds > 0;

    useEffect(() => {
        const controller = new AbortController();
        const signal = controller.signal;
        const queryKey = ["qianxun-account", accountId, tokenId];
        let timer: number | undefined;
        async function run(action: CheckoutAction, quiet = false) {
            if (!quiet) setBusy(true);
            let poll = "";
            try {
                const result = await checkout(accountId, tokenId, action, signal);
                if (signal.aborted) return;
                setError("");
                if (action.action === "methods") {
                    const available = result.methods?.filter(canResume) ?? [];
                    setMethods(available);
                    setMethod(available[0] ?? "");
                    if (!available.length) setError("当前暂无可用的扫码支付方式");
                    return;
                }
                setOrder(result);
                setNow(Date.now());
                if (result.query_failed) setError("渠道暂未确认付款，请稍后再查，避免重复支付。");
                if (!quiet || result.status !== "pending") void client.invalidateQueries({ queryKey });
                if (result.status === "pending" && Date.now() < (result.created_at + 900) * 1000) poll = result.trade_no;
            } catch (e) {
                if (signal.aborted) return;
                setError(e instanceof Error ? e.message : "无法确认充值结果，请稍后重试");
                if (action.action === "create") void client.invalidateQueries({ queryKey });
                if (quiet && action.action === "status") poll = action.trade_no;
            } finally {
                if (!signal.aborted) {
                    setBusy(false);
                    if (poll) timer = window.setTimeout(() => void run({ action: "status", trade_no: poll }, true), 5000);
                }
            }
        }
        void run(request);
        return () => {
            controller.abort();
            window.clearTimeout(timer);
        };
    }, [accountId, tokenId, request, client]);

    useEffect(() => {
        if (!live) return;
        const id = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(id);
    }, [live]);

    const qr = order?.checkout;
    return <AppModal open title="账户充值" width={444} footer={null} onCancel={close} maskClosable={request.action !== "create" || !busy}>
        <div className="qianxun-checkout-form thin-scrollbar max-h-[74vh] space-y-4 overflow-y-auto pt-1">
            <p className="m-0 truncate text-sm text-foreground/70">充值账号　{name}（ID {accountId}）</p>
            {order ? <div className="flex flex-col items-center gap-3 text-center">
                <strong className="text-3xl tabular-nums">￥{(order.amount_cents / 100).toFixed(2)}</strong>
                {order.status === "success" ? <div role="status" className="flex items-center gap-2"><CheckCircle2 className="size-5" />支付成功</div>
                    : live ? <>
                        <span>请使用{names.get(order.payment_method)}扫码付款</span>
                        {qr?.qr_code ? <QRCode type="svg" size={208} value={qr.qr_code} color="#111" bgColor="#fff" bordered={false} />
                            : qr?.qr_image ? <img width={208} height={208} referrerPolicy="no-referrer" alt="付款二维码" src={qr.qr_image} onError={() => setError("付款码加载失败，请重新查询")} />
                            : <p role="status">暂时无法获取付款码，请重新查询</p>}
                        <span role="status" className="text-sm tabular-nums text-foreground/70">待支付 · 剩余 {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>
                    </> : <span role="status">{order.status === "failed" ? "支付失败" : "付款码已过期"}</span>}
                <span className="select-text break-all font-mono text-xs text-foreground/60">{order.trade_no}</span>
                {pending ? <Button block loading={busy} onClick={() => setRequest({ action: "reconcile", trade_no: order.trade_no })}>我已支付，查询结果</Button>
                    : <Button type="primary" block onClick={close}>完成</Button>}
            </div> : busy ? <div role="status" className="flex items-center justify-center gap-3 py-10"><Spin size="small" />{request.action === "methods" ? "正在读取支付方式…" : request.action === "create" ? "正在生成付款码…" : "正在查询订单…"}</div>
                : request.action === "methods" && methods.length ? <>
                    <div className="space-y-2">
                        <label className="block" htmlFor="checkout-amount">充值金额（元）</label>
                        <div className="grid grid-cols-3 gap-2">
                            {[1, 10, 20, 50, 100, 200].map(value => <Button key={value} aria-pressed={cents === value * 100} type={cents === value * 100 ? "primary" : "default"} onClick={() => setAmount(String(value))}>￥{value}</Button>)}
                        </div>
                        <Input id="checkout-amount" inputMode="decimal" prefix="￥" value={amount} placeholder="自定义金额" onChange={e => setAmount(e.target.value)} status={valid ? undefined : "error"} />
                        {!valid && <div role="alert" className="text-xs">请输入 1 至 10,000 元，最多两位小数</div>}
                    </div>
                    <div className="space-y-2">
                        <span className="block">支付方式</span>
                        <div className="flex gap-2">
                            {methods.map(item => <Button key={item} className="flex-1" aria-pressed={method === item} type={method === item ? "primary" : "default"} onClick={() => setMethod(item)}>{names.get(item)}</Button>)}
                        </div>
                    </div>
                    <Button block size="large" type="primary" disabled={!valid || !method} onClick={() => setRequest({ action: "create", amount_cents: cents, payment_method: method, request_id: paymentID() })}>生成付款码</Button>
                </> : null}
            {error && <div role="alert" className="text-sm text-foreground/80">{error}</div>}
            {!order && error && !busy && <Button block onClick={() => setRequest({ ...request })}>{request.action === "create" ? "重试原订单" : "重新加载"}</Button>}
        </div>
    </AppModal>;
}
