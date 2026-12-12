import { Component, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { useEditorSlots, type EditorSlotRegistration } from "@/lib/plugins/editor-slot-registry";
import { pluginMayRenderEditorSlot } from "@/lib/plugins/plugin-permission-check";
import type { EditorSlotKind } from "@/lib/plugins/plugin-types";

function SlotNotice({ children }: { children: ReactNode }) {
    return (
        <div role="status" className="flex min-h-8 shrink-0 items-center gap-2 bg-[var(--director-danger)]/10 px-3 text-[11px] text-[var(--director-danger)]">
            <AlertTriangle className="size-3 shrink-0" />
            <span className="truncate">{children}</span>
        </div>
    );
}

// Invoke the renderer below the boundary so a synchronous failure cannot
// unmount the project editor or another plugin's unsaved controls.
function SlotContent({ entry }: { entry: EditorSlotRegistration }) {
    return <div className="min-h-0 flex-1 overflow-hidden">{entry.render({ pluginId: entry.pluginId })}</div>;
}

class SlotBoundary extends Component<{ entry: EditorSlotRegistration }, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    render() {
        if (this.state.failed) return <SlotNotice>插件 {this.props.entry.pluginId} 加载失败，其他面板仍可使用。</SlotNotice>;
        return <SlotContent entry={this.props.entry} />;
    }
}

export function SlotStack({ slot, emptyHint }: { slot: EditorSlotKind; emptyHint: string }) {
    const entries = useEditorSlots(slot);
    if (!entries.length) {
        return (
            <div className="flex h-full min-h-0 flex-col items-center justify-center gap-3 px-4 text-center">
                <p className="max-w-md text-sm text-[var(--director-dock-fg)]">{emptyHint}</p>
            </div>
        );
    }
    const allowed: ReactNode[] = [];
    const denied: ReactNode[] = [];
    for (const entry of entries) {
        const verdict = pluginMayRenderEditorSlot(entry.pluginId, entry.slot);
        if (verdict.allowed) {
            allowed.push(<SlotBoundary key={entry.id} entry={entry} />);
        } else {
            denied.push(
                <SlotNotice key={entry.id}>
                    {verdict.missing
                        ? `插件 ${entry.pluginId} 缺少 ${verdict.missing} 权限，已停用该面板。`
                        : `插件 ${entry.pluginId} 未注册，已停用该面板。`}
                </SlotNotice>,
            );
        }
    }
    return <>{allowed}{denied}</>;
}
