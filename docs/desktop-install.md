# 安装千寻聚合

安装包不使用付费代码签名证书。Windows 可能显示“未知发布者”或 SmartScreen 提示；macOS 未经过 Apple 公证，首次打开可能被系统阻止。受组织策略或 Smart App Control 限制的设备可能无法运行。请从千寻聚合官网发布中心或 [smkicat/qianxun-juhe Releases](https://github.com/smkicat/qianxun-juhe/releases) 下载，并核对 SHA256。

## Windows x64 · MyGo v0.3.5

1. 确认系统已安装 WebView2。在 [v0.3.5 发布页](https://github.com/smkicat/qianxun-juhe/releases/tag/v0.3.5) 下载 `QianxunJuhe-v0.3.5-windows-amd64-setup.exe` 和 `SHA256SUMS.txt`。在下载目录运行 `Get-FileHash .\QianxunJuhe-v0.3.5-windows-amd64-setup.exe -Algorithm SHA256`，核对文件名及完整校验值。
2. 先从托盘菜单退出运行中的 MyGo。选择当前用户可写的空目录，例如 `D:\QianxunJuhe-v0.3.5`，优先使用 SSD。安装器默认使用 `%LOCALAPPDATA%\Programs\QianxunJuheMyGo`。如果目标中已有文件，请另选目录，切勿清空原目录。
3. 在开始菜单打开「千寻聚合 MyGo」，也可运行安装目录中的 `QianxunMyGo.exe`。首次启动时标题栏显示「正在打开工作区」。机械硬盘初次创建数据目录可能需要十几秒。进入空工作区后，点击侧栏的「项目」进入项目库，点击下方问号可打开新手引导，账号、项目和模型均需重新设置。旧版可继续独立使用。
4. 登录时等系统浏览器打开，按提示确认授权。浏览器未弹出时可复制登录链接。授权过期后可重新连接。进入「存储设置」检查剩余空间，按需下载深度捕捉组件。

**请保留安装目录中的 `data`。** 项目和素材位于 `data\workspace`，WebView2 配置位于 `data\webview`。关闭窗口会隐藏到托盘，完全退出请使用托盘菜单。此版不使用旧版的 ZIP、覆盖安装或自动更新流程。

### 本机剪辑与截帧

将视频导入画布并保存，选中后打开「视频处理 → 视频剪辑」或「视频处理 → 画面裁切」。也可在节点工具栏选择「关键帧截取」或「音视频分离」。处理过程中可用右上角的「取消处理」，开始保存后请等待完成。结果会添加到原片旁边，原片仍可使用。

剪辑最短 0.1 秒。一次最多截取 30 张 PNG。分离音视频将生成无声 MP4 和第一条音轨的 WAV 文件，后者未压缩，请预留磁盘空间。没有音轨时会提示，无法生成音频。

### 在本地拆镜

在普通画布导入本地视频，保存后选中视频，打开「视频处理 → 自动拆镜」。点击时间码定位，输入秒数微调切点。重新检测会替换已有切点。确认后，在画布右侧查看分镜表、分段视频和代表帧。按 Ctrl+Z 可撤销这次画布插入，已入库的素材继续保留。

文字角标可留空。若提示缺少字形，请改用已安装字体支持的文字。自动检测适合硬切，建议先检查闪光和渐变部分。单次最长 30 分钟、最多 64 段，建议在存储设置里查看剩余空间后再处理长视频。

### 连接 MCP 工具（可选）

安装时选用仅自己可写的本地 NTFS 目录。v0.3.3 为新建的本地助手凭据和客户端登记文件设置当前 Windows 用户专用权限。磁盘不支持所需的文件权限时，这些凭据无法写入。请勿把工作区放在其他用户也能修改的共享目录。

1. 启动千寻聚合，打开侧栏「千寻聚合 MCP」。在「命令行工具」里可以查看终端命令名 `qianxuntv`。安装器附带 `cli\qianxuntv.exe`，生成的配置使用绝对路径，连接 MCP 无需设置 PATH。
2. 仅为信任的工具点「连接」，阅读授权范围后再点「生成连接配置」。当前界面新建的连接能读写创作内容，操作审批由接入的工具负责。未计划授权时点「取消」。
3. 按面板说明使用命令或合并 JSON 配置。配置包含专用凭据，只显示一次，不要公开、截图或提交到源码库。终端可能记录命令历史。请保留配置中指向本安装目录 `data\workspace` 的路径。连接期间保持桌面程序运行。
4. 外部工具完成首次访问后，回到面板检查连接状态。停用或配置泄露时，在「管理」中点「断开」并确认。再次连接时重新生成配置。

## 旧版 Wails 与 macOS 预览版

以下说明仅适用于原系列。macOS 的 ARM64 与 Intel amd64 DMG 先以预览版提供，尚未经用户侧真实 Mac 交互安装验收。下文的 QianxunTV 可执行文件和数据目录是兼容标识。

Windows 点击右上角 × 会隐藏到系统托盘；最小化按钮进入任务栏；点击托盘图标可恢复。真正退出请使用托盘菜单“退出千寻聚合”。覆盖安装和卸载会请求明确退出，未能正常退出时可重试或取消。

本项目基于 [glanderness/BeefTV 历史 MIT 提交 2327ee2d](https://github.com/glanderness/BeefTV/commit/2327ee2d80282b10dd8bef0f26b48990d46f5c3b) 独立开发。MIT 材料允许商业使用并须保留版权及许可；后续新增材料及 FFmpeg 等第三方组件适用各自条款。安装包在 `agent-host/licenses`（macOS 为应用包内的 `Contents/Resources/agent-host/licenses`）保留项目来源和许可。

- Windows：运行 `QianxunTV-vX.Y.Z-windows-amd64-setup.exe`。打开后直接确认安装位置即可一键安装，默认 `%LOCALAPPDATA%\Programs\QianxunTV`，覆盖安装会沿用上次的位置；无论选盘符根目录还是文件夹，都会自动装入其下的 `QianxunTV` 子目录。安装时会自动关闭正在运行的旧版 QianxunTV，默认创建开始菜单与桌面快捷方式，完成后可直接勾选启动。安装包以当前用户权限运行，无需管理员权限，因此不能写入 `Program Files` 等位置。WebView2 是运行依赖，缺失时应用会提示下载安装。
- macOS：打开对应芯片的 `.dmg`，将 `QianxunTV.app` 拖到“Applications”，退出磁盘映像后从“应用程序”启动。已有版本时先退出 QianxunTV，再替换应用。
- Ubuntu 24.04 x64：下载 `.deb` 后运行 `sudo apt install ./QianxunTV-vX.Y.Z-linux-amd64.deb`，从应用菜单启动。下载新版 DEB 并再次安装即可升级；DEB 不使用应用内自动更新。

ZIP 仍供便携使用和应用内更新。Windows/macOS 安装后可继续使用应用内更新。旧 ZIP 用户先退出应用，安装新包后用同一系统账户启动；确认旧项目和素材正常，再删除旧程序目录。

应用内更新前会先保存工作区。如果保存失败，可以选择“返回处理”“重试保存”或“仍然更新”。“仍然更新”会关闭并重启应用，尚未保存的修改可能丢失；仍有写入进行时，需要等待保存结束后再更新。

Windows 覆盖安装时如果提示旧程序文件夹被其他程序占用，请关闭正在使用该目录的终端或外部程序，再点击“重试”。仍然失败可以取消安装；如果提示原程序未能恢复，请保留提示中的备份文件夹，不要手动删除。每次安装的日志位于 `%LOCALAPPDATA%\QianxunTV\Installer\*.log`，可将本次日志交给客服，帮助确认失败的步骤和 Windows 错误码。日志包含本机安装路径，请只发给可信的支持人员。

项目、素材、草稿和设置默认存放在独立的用户目录：Windows `%AppData%\QianxunTV`；macOS `~/Library/Application Support/QianxunTV`；Linux `~/.config/QianxunTV`（遵循 `XDG_CONFIG_HOME`）。安装、覆盖安装和卸载不删除这些目录。Windows 的 WebView2 缓存 `%AppData%\QianxunTV.exe` 也会保留。

如果曾通过 `CANVAS_DESKTOP_DATA_DIR` 或 `--data-dir` 指定目录，安装后仍需使用同一目录；不要把工作数据放进程序安装目录。安装包不会搬迁自定义目录，也不会自动找回已经丢失的文件。
