import { Button, Input, Modal, Popconfirm } from "antd";
import localforage from "localforage";
import { useEffect, useState } from "react";

import { captureUserScope, userScopeMatches } from "@/lib/user-scope-guard";
import { ASSISTANT_STARTER_PROMPTS } from "./canvas-assistant-copy";

type Shortcut = { name: string; prompt: string };
const shortcuts = localforage.createInstance({ name: "beeftv-assistant-input", storeName: "shortcuts" });
const starters = ["分镜", "景别", "连线", "检查"].map((name, index) => ({ name, prompt: ASSISTANT_STARTER_PROMPTS[index] }));

export function AssistantShortcuts({ draft, onChange }: { draft: string; onChange: (value: string) => void }) {
    const [scope] = useState(() => captureUserScope());
    const [saved, setSaved] = useState<Shortcut[] | null>(null);
    const [editing, setEditing] = useState<Shortcut | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [original, setOriginal] = useState("");
    const query = draft.slice(1).trim().toLowerCase();
    const items = [...starters, ...(saved ?? [])].filter((item) => item.name.toLowerCase().includes(query));

    useEffect(() => {
        let active = true;
        void shortcuts.getItem<Shortcut[]>(scope.userScope).then((data) => {
            if (active && userScopeMatches(scope)) setSaved(data ?? []);
        }).catch(() => { if (active) setError("本地指令暂时无法读取"); });
        return () => { active = false; };
    }, [scope]);

    async function save(next: Shortcut[]) {
        if (!userScopeMatches(scope) || saving) return;
        setSaving(true);
        try {
            await shortcuts.setItem(scope.userScope, next);
            if (!userScopeMatches(scope)) return;
            setSaved(next);
            setEditing(null);
            setError("");
        } catch {
            setError("未能保存本地指令，请重试");
        } finally {
            setSaving(false);
        }
    }

    function submit() {
        if (!editing || !saved) return;
        const name = editing.name.trim(), prompt = editing.prompt.trim();
        if (!/^[\p{L}\p{N}_-]{1,24}$/u.test(name) || !prompt || prompt.startsWith("/")) {
            setError("请填写指令名称和正文。名称可含中英文、数字、下划线或短横线，正文不能以 / 开头。");
            return;
        }
        const other = saved.filter((item) => item.name !== original);
        if ([...starters, ...other].some((item) => item.name.toLowerCase() === name.toLowerCase())) {
            setError("这个指令名称已被使用");
            return;
        }
        void save([...other, { name, prompt }]);
    }

    return (
        <div className="canvas-assistant-picker" aria-label="快捷指令">
            <div className="flex items-center justify-between text-xs">
                <span>选择指令填入草稿</span>
                <Button size="small" type="text" disabled={!saved || saving} onClick={() => {
                    setOriginal(""); setError(""); setEditing({ name: draft.slice(1, 25).trim(), prompt: "" });
                }}>新建指令</Button>
            </div>
            {items.map((item) => (
                <div key={item.name} className="flex items-center gap-1 text-xs">
                    <button type="button" title={item.prompt} className="min-w-0 flex-1 truncate hover:bg-foreground/5"
                        onClick={() => { if (userScopeMatches(scope)) onChange(item.prompt); }}>
                        <strong>/{item.name}</strong>　{item.prompt}
                    </button>
                    {saved?.includes(item) && <Button size="small" type="text" disabled={saving} onClick={() => {
                        setOriginal(item.name); setEditing(item); setError("");
                    }}>编辑</Button>}
                </div>
            ))}
            {!items.length && saved && <span className="text-xs opacity-70">未找到指令，可以新建或修改搜索词</span>}
            {!editing && error && <span role="alert">{error}</span>}
            <Modal title={original ? "编辑快捷指令" : "新建快捷指令"} open={Boolean(editing)} onCancel={() => { setEditing(null); setError(""); }}
                onOk={submit} okText="保存在本机" cancelText="取消" confirmLoading={saving} closable={!saving} mask={{ closable: !saving }}
                cancelButtonProps={{ disabled: saving }} keyboard={!saving}>
                {editing && <div className="flex flex-col gap-3 py-2">
                    <Input aria-label="指令名称" prefix="/" maxLength={24} placeholder="例如 角色小传" value={editing.name}
                        onChange={(event) => setEditing({ ...editing, name: event.target.value })} />
                    <Input.TextArea aria-label="指令正文" rows={5} maxLength={4000} showCount placeholder="输入要填入助手草稿的提示词"
                        value={editing.prompt} onChange={(event) => setEditing({ ...editing, prompt: event.target.value })} />
                    {error && <span role="alert" className="text-sm text-red-500">{error}</span>}
                    {original && saved && <Popconfirm title="删除此快捷指令？" onConfirm={() => save(saved.filter((item) => item.name !== original))}>
                        <Button danger type="text" disabled={saving} className="self-start">删除指令</Button>
                    </Popconfirm>}
                </div>}
            </Modal>
        </div>
    );
}
