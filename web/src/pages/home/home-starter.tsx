import { useEffect, useRef, useState } from "react";
import { Button, Input, Select } from "antd";
import { ArrowRight } from "lucide-react";
import { useNavigate } from "react-router";
import { canvasStarters, directingStyles, type StarterInput } from "@/lib/canvas/canvas-starters";
import { captureUserScope, userScopeMatches } from "@/lib/user-scope-guard";
import type { beginStarterProject } from "@/services/canvas-starter";

const templateOptions = canvasStarters.map(({ value, label }) => ({ value, label }));
const styleOptions = directingStyles.map(({ value, label }) => ({ value, label }));

export function HomeStarter({ ready }: { ready: boolean }) {
    const navigate = useNavigate();
    const [idea, setIdea] = useState("");
    const [template, setTemplate] = useState<StarterInput["template"]>("idea");
    const [style, setStyle] = useState<StarterInput["style"]>("auto");
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const active = useRef(false);
    const mounted = useRef(false);
    const pending = useRef<ReturnType<typeof beginStarterProject> | null>(null);
    const example = canvasStarters.find(item => item.value === template)?.example;
    const canStart = ready && Boolean(idea.trim() || example);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    const submit = async () => {
        if (!canStart || active.current) return;
        active.current = true;
        setBusy(true);
        setFailed(false);
        const owner = captureUserScope();
        try {
            const { beginStarterProject, finishStarterProject } = await import("@/services/canvas-starter");
            if (!mounted.current || !userScopeMatches(owner)) return;
            const retry = pending.current !== null;
            pending.current ??= beginStarterProject({ idea, template, style }, owner);
            const id = await finishStarterProject(pending.current, retry);
            if (mounted.current && userScopeMatches(owner)) void navigate(`/canvas/${id}`);
        } catch {
            if (mounted.current && userScopeMatches(owner)) setFailed(true);
        } finally {
            active.current = false;
            if (mounted.current && userScopeMatches(owner)) setBusy(false);
        }
    };

    const locked = busy || pending.current !== null;
    return (
        <form className="beeftv-home-starter" aria-label="从创意创建项目" aria-busy={busy}
            onSubmit={event => { event.preventDefault(); void submit(); }}>
            <Input.TextArea aria-label="创意内容" autoSize={{ minRows: 2, maxRows: 5 }}
                placeholder={example || "写下一句创意，或选择起步模板…"} maxLength={4000}
                value={idea} readOnly={locked} onChange={event => setIdea(event.target.value)}
                onKeyDown={event => {
                    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || event.nativeEvent.isComposing) return;
                    event.preventDefault();
                    void submit();
                }} />
            <div className="beeftv-home-starter-controls">
                <Select aria-label="起步模板" value={template} disabled={locked} options={templateOptions} onChange={setTemplate} />
                <Select aria-label="导演风格" value={style} disabled={locked} options={styleOptions} onChange={setStyle} />
                <Button type="primary" htmlType="submit" loading={busy} disabled={!canStart} icon={!busy && <ArrowRight size={15} />}>
                    {busy ? "正在创建…" : failed ? "重试" : "创建项目"}
                </Button>
            </div>
            {failed ? <div role="alert" className="beeftv-home-starter-hint">
                {pending.current ? "项目或助手草稿未能确认保存。重试会沿用同一项目。" : "暂时无法创建项目，创意已保留。"}
                {pending.current && <Button type="link" size="small" onClick={() => {
                    pending.current = null;
                    setFailed(false);
                }}>返回编辑，另建项目</Button>}
            </div> : <div className="beeftv-home-starter-hint">
                {!idea.trim() && example ? "将使用上方示例创意。" : ""}创建可编辑分镜和助手草稿，不会自动发送。
            </div>}
        </form>
    );
}
