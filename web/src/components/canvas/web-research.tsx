import { App, Button, Input, Tooltip } from "antd";
import copyToClipboard from "copy-to-clipboard";
import { Copy, Globe, Square } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { Select } from "@/components/ui/base/select";
import { AppModal } from "@/components/ui/product/app-modal";
import { resolveAssistantModel } from "@/lib/assistant-model";
import { getActiveUserScopeEpoch, subscribeUserScope } from "@/lib/user-scope";
import { researchModelOptions, researchWeb, type ResearchResult } from "@/services/api/web-research";
import { modelOptionLabel, useEffectiveConfig } from "@/stores/use-config-store";

export function WebResearchButton({ disabled, onSettings, compact }: { disabled?: boolean; onSettings?: () => void; compact?: boolean }) {
    const [open, setOpen] = useState(false);
    const epoch = useSyncExternalStore(subscribeUserScope, getActiveUserScopeEpoch, getActiveUserScopeEpoch);
    return <>
        <Tooltip title="联网查资料">
            <Button type="text" size="small" aria-label="联网查资料" disabled={disabled} icon={<Globe size={15} />} onClick={() => setOpen(true)}>
                {compact ? null : "联网查资料"}
            </Button>
        </Tooltip>
        {open && !disabled && <WebResearchDialog key={epoch} onClose={() => setOpen(false)} onSettings={onSettings} />}
    </>;
}

function WebResearchDialog({ onClose, onSettings }: { onClose: () => void; onSettings?: () => void }) {
    const config = useEffectiveConfig();
    const { message } = App.useApp();
    const models = useMemo(() => researchModelOptions(config), [config]);
    const [model, setModel] = useState(() => resolveAssistantModel(config));
    const selected = models.includes(model) ? model : "";
    const [query, setQuery] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [result, setResult] = useState<ResearchResult>();
    const request = useRef<AbortController | null>(null);
    useEffect(() => () => {
        request.current?.abort();
        request.current = null;
    }, []);

    const search = async () => {
        if (request.current || !selected || !query.trim()) return;
        const controller = new AbortController();
        request.current = controller;
        setBusy(true);
        setError("");
        setResult(undefined);
        const timer = window.setTimeout(() => controller.abort(), 120_000);
        try {
            const answer = await researchWeb(config, selected, query, controller.signal);
            if (request.current === controller) setResult(answer);
        } catch (reason) {
            if (request.current !== controller) return;
            if (controller.signal.aborted) setError("已停止等待，渠道可能已受理。再次查询前请确认用量。");
            else setError(reason instanceof Error ? reason.message : "查询失败");
        } finally {
            window.clearTimeout(timer);
            if (request.current === controller) {
                request.current = null;
                setBusy(false);
            }
        }
    };

    const copy = async (text: string) => {
        try {
            if (!await copyToClipboard(text, { format: "text/plain" })) throw new Error();
            message.success("已复制");
        } catch {
            message.error("无法复制，请选中内容手动复制");
        }
    };

    return (
        <AppModal title="联网查资料" open width={660} onCancel={onClose} footer={null} styles={{ body: { maxHeight: "72vh", overflowY: "auto" } }}>
            <div className="grid gap-3 py-2" onKeyDown={(event) => event.stopPropagation()} onDrop={(event) => event.stopPropagation()}>
                {models.length ? <>
                    <Select ariaLabel="检索模型" value={selected || undefined} disabled={busy}
                        options={models.map((value) => ({ value, label: modelOptionLabel(config, value) }))}
                        placeholder="选择支持联网的 Responses 文本模型"
                        onChange={(value) => { setModel(value); setResult(undefined); setError(""); }} />
                    <Input.TextArea aria-label="查询内容" autoSize={{ minRows: 2, maxRows: 6 }} maxLength={800} disabled={busy}
                        value={query} onChange={(event) => { setQuery(event.target.value); setError(""); setResult(undefined); }}
                        placeholder="例如，查找拍摄地的公开历史照片和建筑资料" />
                    <p className="text-xs leading-5 text-foreground/65">查询将发给所选模型和它的搜索服务，可能产生费用。不会附带画布、素材或聊天记录。结果仅供查看和复制。</p>
                    <div className="flex justify-end">
                        {busy ? <Button icon={<Square size={13} />} onClick={() => request.current?.abort()}>停止查询</Button> :
                            <Button type="primary" disabled={!selected || !query.trim()} onClick={() => void search()}>确认联网查询</Button>}
                    </div>
                </> : <>
                    <p>请在模型配置中启用支持 web_search 的 Responses 文本模型。当前没有可选的检索渠道。</p>
                    {onSettings && <Button onClick={() => { onClose(); onSettings(); }}>打开模型配置</Button>}
                </>}
                {busy && <div role="status">正在检索公开资料并整理来源…</div>}
                {error && <div role="alert" className="text-sm text-destructive">{error}</div>}
                {result && <ResearchAnswer result={result} onCopy={copy} />}
            </div>
        </AppModal>
    );
}

function sourceHref(url: string) {
    return window.location.origin === "http://mygo.localhost" ? "/__research_source#" + encodeURIComponent(url) : url;
}

function ResearchAnswer({ result, onCopy }: { result: ResearchResult; onCopy: (text: string) => void }) {
    const { sources, passages } = result;
    const excerpts = passages.map(({ text, citations }) => {
        const chars = Array.from(text);
        let offset = 0;
        const parts = citations.map(({ offset: end, number }) => {
            const before = chars.slice(offset, end).join("");
            offset = end;
            return { before, number };
        });
        return { parts, after: chars.slice(offset).join("") };
    });
    const copyAnswer = () => {
        const lines = excerpts.map(({ parts, after }) => parts.map(({ before, number }) => before + "[" + number + "]").join("") + after);
        const links = sources.map((source, i) => `[${i + 1}] ${source.title} ${source.url}`);
        onCopy(["联网检索摘要（请核对原文）", ...lines, "", ...links].join("\n"));
    };
    return (
        <section className="space-y-3 border-t pt-3" aria-label="联网检索结果">
            <div className="flex items-center justify-between">
                <strong>检索摘要</strong>
                <Button icon={<Copy size={14} />} size="small" onClick={copyAnswer}>复制摘要与来源</Button>
            </div>
            {excerpts.map(({ parts, after }, i) => <p key={i} className="whitespace-pre-wrap break-words text-sm leading-6">
                {parts.map(({ before, number }, j) => {
                    const source = sources[number - 1];
                    return <Fragment key={j}>{before}<a className="mx-1 font-semibold underline" href={sourceHref(source.url)} title={source.title} rel="noopener noreferrer" target="_blank">[{number} · {source.hostname}]</a></Fragment>;
                })}
                {after}
            </p>)}
            <p className="text-xs text-foreground/60">来自模型返回的网页引用，未单独核验原文。打开外部链接前请确认域名。</p>
            <ol className="grid gap-2">
                {sources.map((source, i) => <li key={source.url} className="flex items-center gap-2">
                    <a className="min-w-0 flex-1 break-words" href={sourceHref(source.url)} target="_blank" rel="noopener noreferrer">
                        <span className="underline">[{i + 1}] <bdi>{source.title}</bdi></span>
                        <span className="block text-xs text-foreground/65">{source.hostname}</span>
                    </a>
                    <Button size="small" aria-label={`复制来源 ${i + 1} 链接`} icon={<Copy size={13} />} onClick={() => onCopy(source.url)} />
                </li>)}
            </ol>
        </section>
    );
}
