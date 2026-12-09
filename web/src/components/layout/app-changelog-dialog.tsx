import { motion, useReducedMotion } from "motion/react";
import { ChevronDown } from "lucide-react";

import { appChangelogZh } from "@/components/layout/qianxuntv-changelog.zh";
import { AppModal } from "@/components/ui/product/app-modal/app-modal";
import { aceternityMotion } from "@/lib/aceternity-motion";
import { getDesktopAppBinding } from "@/services/desktop-runtime";

export function AppChangelogDialog({ open, onClose, version }: { open: boolean; onClose: () => void; version: string }) {
    const reducedMotion = useReducedMotion();
    const publishedNotes = appChangelogZh.filter((entry) => entry.version.localeCompare(version, undefined, { numeric: true }) <= 0);
    const notes = publishedNotes[0]?.version === version
        ? publishedNotes
        : [{ version, changes: ["当前版本的更新内容将在发布后提供。"] }, ...publishedNotes];

    return (
        <AppModal
            rootClassName="app-spatial-modal app-changelog-modal"
            title={<div className="app-changelog-heading"><span>更新日志</span><span className="app-changelog-heading-version">{version}</span></div>}
            open={open}
            width={680}
            footer={null}
            centered
            onCancel={onClose}
            modalRender={(node) => (
                <motion.div initial={reducedMotion ? false : { opacity: 0, y: 14, scale: 0.975 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: aceternityMotion.duration.panel, ease: aceternityMotion.easing.enter }}>
                    {node}
                </motion.div>
            )}
        >
            <div className="app-changelog-scroll thin-scrollbar">
                <div className="mb-6 rounded-xl border border-[var(--border)] p-4 text-sm leading-6 text-[var(--muted-foreground)]">
                    <p>千寻聚合从 glanderness/BeefTV 历史 MIT 提交 <code className="break-all">2327ee2d80282b10dd8bef0f26b48990d46f5c3b</code> 独立演进，未从当前分支直接开始。</p>
                    <p>保留原作者版权与许可；第三方组件遵守各自条款。MIT 部分允许按许可条件使用、修改和商业分发。</p>
                    <a className="underline underline-offset-4" href="https://github.com/smkicat/qianxun-juhe" target="_blank" rel="noopener noreferrer" onClick={async (event) => {
                        const open = getDesktopAppBinding()?.OpenBeefTVGitHub;
                        if (!open) return;
                        event.preventDefault();
                        await open();
                    }}>查看源码与许可说明 ↗</a>
                </div>
                {notes.map((entry, index) => (
                    <details className="app-changelog-release" key={entry.version} open={index === 0 ? true : undefined}>
                        <summary className="app-changelog-release-summary">
                            <span>{index === 0 ? "本次更新" : entry.version}</span>
                            <ChevronDown className="app-changelog-chevron" aria-hidden="true" />
                        </summary>
                        <ul className="app-changelog-list">
                            {entry.changes.map((change) => <li key={change}>{change}</li>)}
                        </ul>
                    </details>
                ))}
            </div>
        </AppModal>
    );
}
