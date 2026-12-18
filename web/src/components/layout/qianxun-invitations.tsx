import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { App, Button, Pagination, QRCode, Select, Spin } from "antd";
import { Copy, ImagePlus, RefreshCw } from "lucide-react";

import { AppModal } from "@/components/ui/product/app-modal";
import { useCopyText } from "@/hooks/use-copy-text";
import { getQianxunInvitations, type InvitationOverview } from "@/services/api/beefapi-connection";

const statusNames = new Map([
    ["review", "待审核"], ["pending", "待发放"], ["issued", "已发放"], ["rejected", "未通过"],
]);
const date = new Intl.DateTimeFormat("zh-CN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Shanghai", hourCycle: "h23" });
const money = new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 6 });

function voucher(value: string | number) {
    return /^\d+(?:\.\d+)?$/.test(String(value)) ? "￥" + money.format(Number(value)) : "—";
}

function InvitationShare({ campaign, code, link }: { campaign: InvitationOverview["campaign"]; code: string; link: string }) {
    const { message } = App.useApp();
    const copy = useCopyText();
    const qr = useRef<HTMLDivElement>(null);
    const [poster, setPoster] = useState<Blob>();
    const [preview, setPreview] = useState("");
    useEffect(() => {
        if (!poster) return;
        const url = URL.createObjectURL(poster);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [poster]);
    const validity = campaign.days ? "发放后 " + campaign.days + " 天内有效" : "长期有效";
    const benefit = "你得 " + voucher(campaign.inviter) + "，好友得 " + voucher(campaign.invitee);
    const createPoster = () => {
        const source = qr.current?.querySelector("canvas");
        if (!source?.width) return void message.error("二维码尚未就绪，请稍后重试");
        const canvas = document.createElement("canvas");
        canvas.width = 900;
        canvas.height = 1250;
        const ctx = canvas.getContext("2d");
        if (!ctx) return void message.error("暂时无法生成海报");
        const gradient = ctx.createLinearGradient(0, 0, 900, 1250);
        gradient.addColorStop(0, "#10395a");
        gradient.addColorStop(1, "#10152d");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 900, 1250);
        ctx.textAlign = "center";
        ctx.fillStyle = "#8ae4db";
        ctx.font = "bold 36px Microsoft YaHei, sans-serif";
        ctx.fillText("千寻聚合", 450, 102);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 62px Microsoft YaHei, sans-serif";
        ctx.fillText(campaign.title || "邀请好友，领取模型抵扣券", 450, 220, 802);
        ctx.font = "36px Microsoft YaHei, sans-serif";
        ctx.fillText("新用户得 " + voucher(campaign.invitee) + "   ·   邀请人得 " + voucher(campaign.inviter), 450, 312, 790);
        ctx.fillRect(184, 394, 532, 532);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(source, 210, 420, 480, 480);
        ctx.font = "bold 40px Microsoft YaHei, sans-serif";
        ctx.fillText("扫码注册   ·   邀请码 " + code, 450, 1015, 790);
        ctx.fillStyle = "#cee0ed";
        ctx.font = "28px Microsoft YaHei, sans-serif";
        ctx.fillText("模型抵扣券 · " + validity, 450, 1110);
        ctx.fillText("新账号须通过短信验证，奖励以注册时的活动规则为准", 450, 1170, 790);
        canvas.toBlob(blob => blob ? setPoster(blob) : message.error("生成海报失败，请重试"), "image/png");
    };
    const copyPoster = async () => {
        if (!poster) return;
        try {
            await navigator.clipboard.write([new ClipboardItem({ "image/png": poster })]);
            message.success("海报已复制");
        } catch {
            message.error("无法复制图片，请保存海报或复制推广链接");
        }
    };
    return <div className="flex flex-wrap items-center justify-between gap-5 rounded-xl border border-border bg-foreground/[0.025] p-5">
        <div className="min-w-0 flex-1 basis-64 space-y-3">
            <h3 className="m-0 text-base font-semibold">{campaign.title || "邀请好友，领取模型抵扣券"}</h3>
            <p className="m-0 text-lg font-semibold tabular-nums">{benefit}</p>
            <p className="m-0 text-xs text-foreground/65">模型抵扣券 · {validity}{campaign.ends > 0 && " · 活动截止 " + date.format(campaign.ends * 1000)}</p>
            <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-foreground/70">我的邀请码</span>
                <code className="select-text break-all font-mono text-base font-semibold tracking-wider">{code}</code>
                <Button aria-label="复制邀请码" type="text" size="small" icon={<Copy className="size-4" />} onClick={() => void copy(code, "邀请码已复制")} />
            </div>
            <div className="select-text break-all font-mono text-sm text-foreground/70">{link}</div>
            <div className="flex flex-wrap gap-2">
                <Button type="primary" icon={<Copy className="size-4" />} onClick={() => void copy(link, "推广链接已复制")}>复制推广链接</Button>
                <Button icon={<ImagePlus className="size-4" />} onClick={createPoster}>生成分享海报</Button>
            </div>
        </div>
        <div ref={qr} className="mx-auto flex flex-col items-center gap-2">
            <QRCode value={link} type="canvas" size={168} color="#101828" bgColor="#fff" bordered={false} errorLevel="M" />
            <span className="text-xs text-foreground/65">好友扫码注册</span>
        </div>
        {poster && preview && <AppModal open width={402} title="分享海报" footer={null} onCancel={() => { setPoster(undefined); setPreview(""); }}>
            <img className="mx-auto block max-h-[62vh] max-w-full rounded-xl" alt="邀请好友海报" src={preview} />
            <div className="mt-4 flex justify-center gap-3">
                <Button type="primary" onClick={() => void copyPoster()}>复制海报</Button>
                <Button href={preview} download="千寻聚合邀请海报.png">保存海报</Button>
            </div>
        </AppModal>}
    </div>;
}

export function QianxunInvitations({ accountId, tokenId }: { accountId: string; tokenId: string }) {
    const [page, setPage] = useState(1);
    const [status, setStatus] = useState("");
    const query = useQuery({
        queryKey: ["qianxun-account", accountId, tokenId, "invitations", page, status],
        queryFn: ({ signal }) => getQianxunInvitations(page, status, signal),
        gcTime: 0, retry: false, refetchInterval: 60_000,
    });
    const data = !query.isError && query.data?.accountId === accountId && query.data.tokenId === tokenId ? query.data : null;
    const campaign = data?.campaign;
    const stats = data?.stats;
    const records = data?.records;
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!campaign?.ends) return;
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [campaign?.ends]);
    const active = campaign?.active && campaign.managed && (!campaign.ends || campaign.ends * 1000 > now);
    return <section aria-label="邀请推广" className="space-y-4" aria-busy={query.isFetching}>
        <div className="flex items-center justify-between gap-2">
            <strong className="text-sm">我的邀请</strong>
            <Button size="small" type="text" aria-label="刷新邀请信息" loading={query.isFetching} icon={<RefreshCw className="size-4" />} onClick={() => void query.refetch()}>刷新</Button>
        </div>
        {query.isPending ? <div role="status" className="flex items-center justify-center gap-3 py-12"><Spin size="small" />正在读取邀请信息…</div>
            : !data || !campaign ? <div role="alert" className="text-sm text-foreground/70">暂时无法读取邀请信息，请刷新重试。</div>
            : <>
                {stats?.blocked ? <div role="status" className="rounded-xl border border-border p-4">邀请权限已暂停 {stats.access.reason}{stats.access.until > 0 && " · 至 " + date.format(stats.access.until * 1000)}</div>
                    : active && stats?.code && data.link ? <InvitationShare key={data.link} campaign={campaign} code={stats.code} link={data.link} />
                    : <p role="status">邀请活动暂未开放</p>}
                {stats && <dl className="grid grid-cols-2 gap-4 py-2 sm:grid-cols-4">
                    {([["邀请人数", stats.totals.count], ["已发放", stats.totals.issued], ["待审核", stats.totals.review], ["待发放", stats.totals.pending],
                        ["累计奖励", voucher(stats.balance.face)], ["可用抵扣券", voucher(stats.balance.remaining)], ["已使用", voucher(stats.balance.used)], ["冻结中", voucher(stats.balance.frozen)]] as const)
                        .map(([label, value]) => <div key={label}><dt className="text-xs text-foreground/60">{label}</dt><dd className="m-0 mt-1 break-all text-base font-semibold tabular-nums">{value}</dd></div>)}
                </dl>}
                {records && <>
                    <div className="flex items-center justify-between gap-2 border-t border-border pt-4">
                        <strong className="text-sm">邀请与奖励明细</strong>
                        <Select aria-label="筛选邀请状态" className="min-w-28" size="small" value={status} onChange={v => { setStatus(v); setPage(1); }} options={[{ value: "", label: "全部状态" }, ...Array.from(statusNames, ([value, label]) => ({ value, label }))]} />
                    </div>
                    {!records.items.length ? <p className="py-4 text-center text-sm text-foreground/60">{status ? "暂无符合条件的记录" : "暂无邀请记录"}</p> :
                        <ul className="m-0 list-none p-0">{records.items.map(item => <li key={item.id} className="border-b border-border py-3 text-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span>{item.incoming ? "受邀注册 · " + (item.inviter_name || "邀请人") : "邀请好友 · " + (item.invitee_name || "新用户")}</span>
                                <span className="text-xs text-foreground/60">{date.format(item.created_at * 1000)}</span>
                                <span>{statusNames.get(item.status) ?? "待确认"}</span>
                            </div>
                            {item.rewards?.map((r, i) => <p key={i} className="m-0 mt-2 text-xs text-foreground/70">抵扣券 {voucher(r.balance.face)} · {r.revoked ? "已回收" : "可用 " + voucher(r.balance.remaining)}{r.expires > 0 && " · 到期 " + date.format(r.expires * 1000)}</p>)}
                        </li>)}</ul>}
                    <Pagination hideOnSinglePage showSizeChanger={false} current={page} pageSize={10} total={records.total} onChange={setPage} size="small" />
                </>}
                {campaign.managed && <aside className="space-y-1 text-xs leading-5 text-foreground/70">
                    <strong>奖励规则</strong>
                    <p className="m-0">仅限通过短信验证的新账号，每个手机号可受邀一次。抵扣券按模型规则抵扣，不可转让、提现或购买预付密钥。异常注册可能需审核，违规奖励会被回收。</p>
                    {campaign.rules && <p className="m-0 whitespace-pre-wrap break-words">{campaign.rules}</p>}
                </aside>}
            </>}
    </section>;
}
