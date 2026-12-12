import { useSyncExternalStore } from "react";

import type { EditorSlotKind } from "./plugin-types";

export type EditorSlotRenderer = (context: { pluginId: string }) => React.ReactNode;

export type EditorSlotRegistration = {
    id: number;
    pluginId: string;
    slot: EditorSlotKind;
    priority: number;
    order: number;
    render: EditorSlotRenderer;
};

export type RegisterEditorSlotInput = {
    pluginId: string;
    slot: EditorSlotKind;
    priority?: number;
    render: EditorSlotRenderer;
};

let nextOrder = 0;
let nextId = 0;
const registrations = new Map<EditorSlotKind, EditorSlotRegistration[]>();
const emptySlots: EditorSlotRegistration[] = [];
const listeners = new Set<() => void>();

function emitChange(): void {
    for (const listener of listeners) listener();
}

/** 订阅插槽注册表变化（插件启停时 UI 刷新）。返回取消订阅函数。 */
export function subscribeEditorSlots(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/** Only the changed panel receives a new snapshot. */
export function useEditorSlots(slot: EditorSlotKind): readonly EditorSlotRegistration[] {
    const snapshot = () => registrations.get(slot) ?? emptySlots;
    return useSyncExternalStore(subscribeEditorSlots, snapshot, snapshot);
}

export function registerEditorSlot(input: RegisterEditorSlotInput): () => void {
    const { slot, pluginId } = input;
    const id = nextId++;
    const items = getEditorSlots(slot).filter((entry) => entry.pluginId !== pluginId);
    items.push({ id, pluginId, slot, priority: input.priority ?? 0, order: nextOrder++, render: input.render });
    items.sort((a, b) => b.priority - a.priority || a.order - b.order);
    registrations.set(slot, items);
    emitChange();
    return () => {
        if (registrations.get(slot)?.some((entry) => entry.id === id)) {
            unregisterEditorSlot(pluginId, slot);
        }
    };
}

function removeFromSlot(pluginId: string, slot: EditorSlotKind): boolean {
    const current = registrations.get(slot);
    if (!current) return false;
    const next = current.filter((entry) => entry.pluginId !== pluginId);
    if (next.length === current.length) return false;
    if (next.length) registrations.set(slot, next);
    else registrations.delete(slot);
    return true;
}

export function unregisterEditorSlot(pluginId: string, slot: EditorSlotKind): void {
    if (removeFromSlot(pluginId, slot)) emitChange();
}

/** Remove all contributions before notifying the editor. */
export function unregisterPluginSlots(pluginId: string): void {
    let changed = false;
    for (const slot of registrations.keys()) {
        if (removeFromSlot(pluginId, slot)) changed = true;
    }
    if (changed) emitChange();
}

export function getEditorSlots(slot: EditorSlotKind): EditorSlotRegistration[] {
    return registrations.get(slot)?.slice() ?? [];
}
