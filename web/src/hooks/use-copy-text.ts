import { App } from "antd";
import copy from "copy-to-clipboard";

export function useCopyText() {
    const { message } = App.useApp();

    return async (value: string, successText = "已复制") => {
        try {
            if (await copy(value)) {
                message.success(successText);
                return true;
            }
        } catch {
            // The selectable source remains available when clipboard access fails.
        }
        message.error("复制失败，请手动选择并复制链接或文字");
        return false;
    };
}
