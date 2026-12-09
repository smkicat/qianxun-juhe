import { Globe } from "lucide-react";
import { getDesktopAppBinding } from "@/services/desktop-runtime";

export function WorkspaceSidebarSocialLinks() {
    const openWebsite = async (event: React.MouseEvent<HTMLAnchorElement>) => {
        const openInBrowser = getDesktopAppBinding()?.OpenBeefTVWebsite;
        if (!openInBrowser) return;
        event.preventDefault();
        await openInBrowser();
    };
    return (
        <div className="app-workspace-social-links">
            <a className="app-workspace-social-action" href="https://qianxunjuhe.com/" target="_blank" rel="noopener noreferrer" aria-label="打开千寻聚合官网" title="千寻聚合官网" onClick={openWebsite}>
                <Globe aria-hidden="true" />
            </a>
        </div>
    );
}
