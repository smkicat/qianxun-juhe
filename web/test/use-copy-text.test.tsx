import { expect, mock, spyOn, test } from "bun:test";
import { App } from "antd";
import * as clipboard from "copy-to-clipboard";
import { renderToStaticMarkup } from "react-dom/server";

import { useCopyText } from "../src/hooks/use-copy-text";

test("copy feedback reports success only when the system clipboard accepts the text", async () => {
    const success = mock(() => {});
    const error = mock(() => {});
    const app = spyOn(App, "useApp").mockReturnValue({ message: { success, error } } as unknown as ReturnType<typeof App.useApp>);
    const copy = spyOn(clipboard, "default");
    let copyText: ReturnType<typeof useCopyText>;
    function Harness() {
        copyText = useCopyText();
        return null;
    }
    try {
        renderToStaticMarkup(<Harness />);
        const link = "https://qianxunjuhe.com/desktop-auth?user_code=ABCD-EFGH";
        copy.mockResolvedValueOnce(true);
        await copyText!(link, "登录链接已复制");
        expect(copy).toHaveBeenLastCalledWith(link);
        expect(success).toHaveBeenCalledWith("登录链接已复制");
        expect(error).not.toHaveBeenCalled();
        success.mockClear();
        for (const fail of [async () => false, async () => { throw new Error("Clipboard unavailable"); }]) {
            copy.mockImplementationOnce(fail);
            await copyText!(link);
            expect(success).not.toHaveBeenCalled();
            expect(error).toHaveBeenCalledWith("复制失败，请手动选择并复制链接或文字");
        }
    } finally {
        app.mockRestore();
        copy.mockRestore();
    }
});
