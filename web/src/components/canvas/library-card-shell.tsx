import type { KeyboardEvent, ReactNode } from "react";

import { cn } from "@/lib/utils";

export type LibraryActivity = { running: number; pending: number };

export function ProjectActivityIndicators({ activity }: { activity?: LibraryActivity }) {
    if (!activity) return null;
    return <>
        {activity.running > 0 && <span className="inline-flex items-center gap-1"><i aria-hidden className="size-1.5 rounded-full bg-sky-500" />{activity.running} 进行中</span>}
        {activity.pending > 0 && <span className="inline-flex items-center gap-1"><i aria-hidden className="size-1.5 rounded-full bg-amber-500" />{activity.pending} 待确认</span>}
    </>;
}

type LibraryCardShellProps = {
    ariaLabel: string;
    className?: string;
    cover: ReactNode;
    title: ReactNode;
    updatedAt: string;
    activity?: LibraryActivity;
    actions?: ReactNode;
    onOpen: () => void;
    onPointerEnter?: () => void;
    onPointerDown?: () => void;
    onFocusCapture?: () => void;
    openDisabled?: boolean;
    onboardingProjectId?: string;
};

/** Shared visual shell for folder and project cards. Only cover and actions vary. */
export function LibraryCardShell({ ariaLabel, className, cover, title, updatedAt, activity, actions, onOpen, onPointerEnter, onPointerDown, onFocusCapture, openDisabled = false, onboardingProjectId }: LibraryCardShellProps) {
    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.target !== event.currentTarget || openDisabled) return;
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onOpen();
        }
    };

    return (
        <article className={cn("libtv-library-card", className)} onPointerEnter={onPointerEnter} onPointerDown={onPointerDown} onFocusCapture={onFocusCapture}>
            <div className="libtv-library-card-open" data-onboarding-project={onboardingProjectId} role="button" tabIndex={0} aria-label={ariaLabel} aria-disabled={openDisabled || undefined} onClick={() => !openDisabled && onOpen()} onKeyDown={handleKeyDown}>
                <div className="libtv-library-card-cover" aria-hidden="true">{cover}</div>
                <div className="libtv-library-card-body">
                    <div className="libtv-library-card-title">{title}</div>
                    <span className="libtv-library-card-date flex flex-wrap items-center gap-x-2">
                        <time dateTime={updatedAt}>{formatLibraryDate(updatedAt)}</time>
                        <ProjectActivityIndicators activity={activity} />
                    </span>
                </div>
            </div>
            {actions}
        </article>
    );
}

export function formatLibraryDate(value: string) {
    const timestamp = Date.parse(value);
    if (!Number.isFinite(timestamp)) return "时间不可用";
    const date = new Date(timestamp);
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}
