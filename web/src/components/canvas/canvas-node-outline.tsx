import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Button, Grid, Input, Select } from "antd";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ChevronRight, File, Layers, ListTree, Search, Sparkles, X } from "lucide-react";
import { AppDrawer } from "@/components/ui/product/app-drawer";
import { buildCanvasOutline, filterCanvasOutline, outlineSelection } from "@/lib/canvas/canvas-node-outline";
import { clearOutlineDrag, startOutlineDrag } from "@/lib/canvas/canvas-outline-reference";
import { getNodeIcon, getNodeListLabel } from "@/lib/canvas/node-registry";
import { canvasThemes } from "@/lib/canvas-theme";
import { useActiveTheme } from "@/stores/canvas/use-canvas-theme-store";
import { CanvasNodeType, type CanvasNodeData } from "@/types/canvas";

type Props = {
    canvasId: string;
    nodes: CanvasNodeData[];
    selected: ReadonlySet<string>;
    readOnly: boolean;
    onSelect: (ids: Set<string>) => void;
    onToggle: (node: CanvasNodeData) => void;
    onReference: (ids: string[]) => void;
    onClose: () => void;
};

export function CanvasNodeOutline({ canvasId, nodes, selected, readOnly, onSelect, onToggle, onReference, onClose }: Props) {
    const theme = canvasThemes[useActiveTheme()];
    const docked = Boolean(Grid.useBreakpoint().lg);
    const [text, setText] = useState("");
    const query = useDeferredValue(text);
    const [type, setType] = useState("");
    const [group, setGroup] = useState<string | null>(null);
    const [cursor, setCursor] = useState(0);
    const anchor = useRef<string | undefined>(undefined);
    const list = useRef<HTMLDivElement>(null);
    const outline = useMemo(() => buildCanvasOutline(nodes), [nodes]);
    const groupOptions = useMemo(() => [
        { label: "未分组", value: "" },
        ...outline.groups.map((node) => ({ label: node.title || "未命名分组", value: node.id })),
    ], [outline]);
    const typeOptions = useMemo(() => Array.from(outline.types, ([value, label]) => ({ value, label })), [outline]);
    const { rows, matches } = useMemo(() => filterCanvasOutline(outline.rows, query, type, group), [outline, query, type, group]);
    const rowKey = useCallback((index: number) => rows[index].node.id, [rows]);
    const virtual = useVirtualizer({
        count: rows.length,
        getScrollElement: () => list.current,
        getItemKey: rowKey,
        estimateSize: () => 44,
        overscan: 6,
    });
    const active = Math.min(cursor, Math.max(0, rows.length - 1));
    useEffect(() => clearOutlineDrag, []);
    useEffect(() => {
        if (group && !outline.groups.some((node) => node.id === group)) setGroup(null);
        if (type && !outline.types.has(type)) setType("");
    }, [group, type, outline]);
    useEffect(() => {
        anchor.current = undefined;
        // Ancestors provide context. Enter should locate the actual match.
        setCursor(Math.max(0, rows.findIndex(({ node }) => matches.has(node.id))));
        if (list.current) list.current.scrollTop = 0;
    }, [query, type, group]);
    useEffect(() => {
        if (selected.size !== 1) return;
        const index = rows.findIndex((row) => selected.has(row.node.id));
        if (index < 0) return;
        setCursor(index);
        virtual.scrollToIndex(index, { align: "auto" });
    }, [selected, virtual]);

    const choose = (index: number, toggle: boolean, range: boolean) => {
        if (!rows[index]) return;
        const next = outlineSelection(rows, matches, selected, index, anchor.current, toggle, range);
        if (!range || !anchor.current) anchor.current = rows[index].node.id;
        setCursor(index);
        onSelect(next);
        if (!docked && !toggle && !range) onClose();
    };
    const navigate = (event: KeyboardEvent) => {
        if (event.nativeEvent.isComposing || !rows.length || query !== text) return;
        const key = event.key;
        if (key === "Enter" || (key === " " && event.target === list.current)) {
            event.preventDefault();
            choose(active, event.ctrlKey || event.metaKey || key === " ", event.shiftKey);
            return;
        }
        if (event.target === list.current && (key === "ArrowLeft" || key === "ArrowRight")) {
            event.preventDefault();
            const row = rows[active];
            if (row.childCount && !readOnly && (key === "ArrowRight") === row.collapsed) onToggle(row.node);
            else if (key === "ArrowLeft" && row.depth) {
                const parent = rows.findIndex(({ node }) => node.id === row.ancestors.at(-1));
                if (parent >= 0) { setCursor(parent); virtual.scrollToIndex(parent, { align: "auto" }); }
            } else if (key === "ArrowRight" && rows[active + 1]?.depth > row.depth) {
                setCursor(active + 1);
                virtual.scrollToIndex(active + 1, { align: "auto" });
            }
            return;
        }
        if (key !== "ArrowDown" && key !== "ArrowUp") return;
        event.preventDefault();
        const index = Math.max(0, Math.min(rows.length - 1, active + (key === "ArrowDown" ? 1 : -1)));
        setCursor(index);
        virtual.scrollToIndex(index, { align: "auto" });
    };

    const content = (
        <div className="flex h-full min-h-0 flex-col text-sm" data-canvas-no-zoom data-canvas-wheel-scroll
            style={{ background: theme.spatial.elevated, color: theme.node.text }}
            onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === "Escape" && !event.nativeEvent.isComposing && !event.defaultPrevented) onClose();
            }}>
            <div className="flex items-center gap-2 px-3 py-2">
                <ListTree size={17} />
                <h2 className="grow font-medium">节点大纲</h2>
                <span className="text-xs tabular-nums opacity-65">{matches.size} / {nodes.length}</span>
                <Button size="small" type="text" aria-label="关闭节点大纲" onClick={onClose} icon={<X size={15} />} />
            </div>
            <div className="flex flex-col gap-2 px-3 pb-3">
                <Input allowClear aria-label="搜索大纲" placeholder="搜索名称、正文或标签" prefix={<Search size={14} />}
                    value={text} onChange={(event) => setText(event.target.value)} onKeyDown={navigate}
                    aria-controls="canvas-outline-list" aria-activedescendant={rows[active] ? "canvas-outline-" + rows[active].node.id : undefined} />
                <div className="grid grid-cols-2 gap-2">
                    <Select size="small" allowClear aria-label="按分组筛选" placeholder="全部分组" options={groupOptions}
                        value={group ?? undefined} onChange={(value) => setGroup(value ?? null)} />
                    <Select size="small" allowClear aria-label="按类型筛选" placeholder="全部类型" options={typeOptions}
                        value={type || undefined} onChange={(value) => setType(value || "")} />
                </div>
            </div>
            <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-2" id="canvas-outline-list" role="tree"
                aria-label="画布节点大纲" aria-multiselectable tabIndex={0} ref={list} onKeyDown={navigate}
                aria-activedescendant={rows[active] ? "canvas-outline-" + rows[active].node.id : undefined}>
                {!rows.length && <p className="px-3 py-8 text-center text-xs opacity-60">{nodes.length ? "没有匹配节点" : "当前画布还没有节点"}</p>}
                <div className="relative" style={{ height: virtual.getTotalSize() }}>
                    {virtual.getVirtualItems().map(({ index, start, size }) => {
                        const { node, depth, childCount, collapsed } = rows[index];
                        const label = getNodeListLabel(node.type);
                        const title = node.title || label;
                        const batch = Boolean(node.metadata?.isBatchRoot);
                        const isSelected = selected.has(node.id);
                        const canToggle = !readOnly && childCount > 0 && (batch || node.type === CanvasNodeType.Frame);
                        return (
                            <div key={node.id} id={"canvas-outline-" + node.id} role="treeitem" aria-label={title}
                                aria-level={depth + 1} aria-selected={isSelected} aria-expanded={childCount ? !collapsed : undefined}
                                className="absolute inset-x-0 top-0 flex select-none items-center gap-1 rounded-[var(--r-md)] pr-2 hover:bg-[var(--surface-hover)]"
                                style={{ height: size, transform: `translateY(${start}px)`, paddingLeft: depth * 14,
                                    background: isSelected ? theme.toolbar.activeBg : undefined,
                                    boxShadow: active === index ? `inset 0 0 0 1px ${theme.node.activeStroke}` : undefined }}>
                                {canToggle ? <button type="button" className="grid size-6 shrink-0 place-items-center rounded hover:bg-[var(--surface-hover)]"
                                    aria-label={(collapsed ? "展开" : "折叠") + title} onClick={() => onToggle(node)}>
                                    <ChevronRight className={collapsed ? "" : "rotate-90"} size={14} />
                                </button> : <span className="w-6 shrink-0" />}
                                <button type="button" className="flex h-full min-w-0 flex-1 items-center gap-2 text-left"
                                    draggable={!readOnly} onDragEnd={clearOutlineDrag}
                                    onDragStart={(event) => {
                                        if (readOnly) { event.preventDefault(); return; }
                                        startOutlineDrag(event.dataTransfer, canvasId, isSelected ? [...selected] : [node.id]);
                                    }}
                                    onClick={(event) => choose(index, event.ctrlKey || event.metaKey, event.shiftKey)}>
                                    <span aria-hidden className="shrink-0 opacity-70 [&_svg]:size-4">{batch ? <Layers /> : getNodeIcon(node.type) || <File />}</span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-xs font-medium" title={title}>{title}</span>
                                        <span className="block truncate text-[11px] opacity-60">{batch ? "批量图片" : label}{childCount ? " · " + childCount : ""}{node.metadata?.status === "loading" ? " · 处理中" : node.metadata?.status === "error" ? " · 失败" : ""}</span>
                                    </span>
                                </button>
                            </div>
                        );
                    })}
                </div>
            </div>
            <div className="flex flex-col gap-2 border-t px-3 py-3" style={{ borderColor: theme.toolbar.border }}>
                <div className="flex items-center justify-between gap-2">
                    <span className="text-xs opacity-65">已选 {selected.size} 个</span>
                    {!readOnly && <Button size="small" disabled={!selected.size} icon={<Sparkles size={13} />} onClick={() => {
                        onReference([...selected]);
                        if (!docked) onClose();
                    }}>引用到助手</Button>}
                </div>
                <span className="text-[11px] opacity-60">Ctrl / ⌘ 多选 · Shift 连选{!readOnly && docked ? " · 可拖入助手" : ""}</span>
            </div>
        </div>
    );
    if (!docked) return <AppDrawer flush open closable={false} placement="left" size="min(320px, 90vw)" aria-label="节点大纲" onClose={onClose}>{content}</AppDrawer>;
    return <aside className="w-64 shrink-0 border-r" style={{ borderColor: theme.toolbar.border }} aria-label="节点大纲">{content}</aside>;
}
