import { Button, Input, Modal, Tooltip } from "antd";
import localforage from "localforage";
import { NotebookPen } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { captureUserScope, userScopeMatches } from "@/lib/user-scope-guard";

const preferences = localforage.createInstance({ name: "beeftv-assistant-input", storeName: "instructions" });
const maxLength = 8000;

export function AssistantInstructions({ disabled, onApply }: { disabled: boolean; onApply: (instructions: string) => void }) {
    const [scope] = useState(() => captureUserScope());
    const [open, setOpen] = useState(false);
    const [value, setValue] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const picker = useRef<HTMLInputElement>(null);
    const live = useRef(false);
    useEffect(() => {
        live.current = true;
        return () => { live.current = false; };
    }, []);

    async function load(file?: File) {
        setBusy(true);
        setError("");
        try {
            if (file && (file.size > 64 * 1024 || !/\.(md|txt)$/i.test(file.name))) throw new Error("请选择不超过 64 KB 的 Markdown 或文本文件");
            const text = file ? await file.text() : await preferences.getItem<string>(scope.userScope) ?? "";
            if (!live.current || !userScopeMatches(scope)) return;
            if (text.length > maxLength || text.includes("\u0000")) throw new Error("创作说明仅支持 8000 字符以内的文本");
            setValue(text);
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "说明读取失败");
        } finally {
            setBusy(false);
        }
    }

    async function save(apply: boolean) {
        if (!userScopeMatches(scope) || disabled || busy) return;
        setBusy(true);
        try {
            const text = value.trim();
            if (text) await preferences.setItem(scope.userScope, text);
            else await preferences.removeItem(scope.userScope);
            if (!live.current || !userScopeMatches(scope)) return;
            if (apply && text) onApply(text);
            setOpen(false);
        } catch {
            setError("创作说明保存失败，当前输入已保留");
        } finally {
            setBusy(false);
        }
    }

    return <>
        <Tooltip title="个人创作说明">
            <Button type="text" size="small" aria-label="个人创作说明" disabled={disabled} icon={<NotebookPen className="size-4" />}
                onClick={() => { setValue(""); setOpen(true); void load(); }} />
        </Tooltip>
        <Modal open={open} title="个人创作说明" onCancel={() => setOpen(false)} closable={!busy} keyboard={!busy} mask={{ closable: !busy }}
            footer={<div className="flex flex-wrap justify-end gap-2">
                <Button disabled={busy} onClick={() => setOpen(false)}>取消</Button>
                <Button disabled={busy || disabled || Boolean(error)} onClick={() => void save(false)}>{value.trim() ? "仅保存在本机" : "清除本机说明"}</Button>
                <Button type="primary" disabled={busy || disabled || !value.trim() || Boolean(error)} onClick={() => void save(true)}>保存并填入草稿</Button>
            </div>}>
            <p className="mb-3 text-sm text-foreground/70">可写下风格、角色设定和分镜要求，或导入 AGENTS.md。请先核对内容。说明只在你选择填入草稿并发送后交给助手，不会自动执行文件里的命令。</p>
            <Input.TextArea rows={9} aria-label="说明内容" maxLength={maxLength} disabled={busy} value={value}
                placeholder="例如，全片使用自然光，先列分镜和参考素材，等我确认再制作。"
                onChange={(event) => { setValue(event.target.value); setError(""); }} />
            <div className="mt-2 flex items-center justify-between text-xs">
                <Button size="small" disabled={busy} onClick={() => picker.current?.click()}>导入 Markdown 或文本</Button>
                <input ref={picker} hidden type="file" accept=".md,.txt" onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void load(file);
                }} />
                <span>{value.length} / {maxLength}</span>
            </div>
            {error && <p role="alert" className="mt-2 text-red-500">{error}</p>}
        </Modal>
    </>;
}
