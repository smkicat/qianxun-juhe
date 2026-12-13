import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { App, Button, Popconfirm } from "antd";
import { LockKeyhole, LockKeyholeOpen } from "lucide-react";
import { Link } from "react-router";

import { AppModal } from "@/components/ui/product/app-modal";
import { captureUserScope, userScopeMatches } from "@/lib/user-scope-guard";
import { setProjectAssetFinalized, type ProjectAsset } from "@/services/api/projects";

type Props = { projectId: string; asset: ProjectAsset; disabled: boolean };

export function ProjectAssetVersionActions({ projectId, asset, disabled }: Props) {
    const [showEarlier, setShowEarlier] = useState(false);
    const { message } = App.useApp();
    const client = useQueryClient();
    const locked = asset.status === "locked";
    const earlier = asset.earlierShots || [];
    const change = useMutation({
        mutationFn: (owner: ReturnType<typeof captureUserScope>) => setProjectAssetFinalized(projectId, asset, !locked, owner),
        onSuccess: async (result, owner) => {
            if (!userScopeMatches(owner)) return;
            message.success(result.locked ? "已定稿，后续修改需要先解锁" : "已解锁，现有镜头仍保留原版本");
            await client.invalidateQueries({ queryKey: ["project"] });
        },
        onError: (error, owner) => {
            if (!userScopeMatches(owner)) return;
            message.error(error instanceof Error ? error.message : "操作失败，请刷新素材");
            void client.invalidateQueries({ queryKey: ["project", projectId, "assets"] });
        },
    });
    if (!asset.primaryVersionId || !asset.currentVersion) return null;
    const version = `v${asset.currentVersion}`;
    const action = locked ? "解锁" : "定稿";
    const count = new Set(earlier.map(item => item.shotId)).size;
    return (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
            <Popconfirm title={`${action}「${asset.title}」${version}？`}
                description={locked ? "解锁后所有引用此素材的项目均可再次修改。已有镜头不会自动更新。" : "所有项目共用此定稿状态。定稿后，编辑、生成新版和删除都需要先在桌面端解锁。"}
                okText={`确认${action}`} cancelText="取消" onConfirm={() => change.mutate(captureUserScope())}>
                <Button size="small" disabled={disabled} loading={change.isPending} aria-label={`${action} ${asset.title} ${version}`}
                    icon={locked ? <LockKeyhole size={13} /> : <LockKeyholeOpen size={13} />}>
                    {locked ? "已定稿 · 解锁" : `定稿 ${version}`}
                </Button>
            </Popconfirm>
            {count > 0 && (
                <Button type="link" size="small" className="!px-0" onClick={() => setShowEarlier(true)}>
                    {count} 个镜头用旧版
                </Button>
            )}
            {showEarlier && <AppModal open title={`${asset.title} · 当前 ${version}`} footer={null} onCancel={() => setShowEarlier(false)}>
                <p className="mb-3 text-sm text-foreground/65">以下镜头仍然引用之前的版本。查看镜头不会改变已有画面或声音。</p>
                <ul className="max-h-[52vh] list-none divide-y divide-border overflow-auto p-0">
                    {earlier.map(item => (
                        <li className="flex items-center justify-between gap-3 py-3" key={`${item.shotId}-${item.version}`}>
                            <span className="min-w-0 break-words">{item.unitTitle || "未分章"} · {item.title} · v{item.version}</span>
                            {item.unitId && <Link className="shrink-0 text-[var(--workspace-accent)] hover:underline"
                                to={`/projects/${encodeURIComponent(projectId)}/workflow/${encodeURIComponent(item.unitId)}/storyboard?shot=${encodeURIComponent(item.shotId)}`}>
                                查看镜头
                            </Link>}
                        </li>
                    ))}
                </ul>
            </AppModal>}
        </div>
    );
}
