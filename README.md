<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/brand/qianxun-juhe/qianxun-wordmark-dark.png">
  <img src="assets/brand/qianxun-juhe/qianxun-wordmark-light.png" alt="千寻聚合" width="300">
</picture>

# 千寻聚合

面向 AI 视频创作的开源桌面工作台。从提示词、参考素材到视频生成，再到本地画布整理、剪辑和导出，在自己的电脑上完成创作。默认连接[千寻聚合](https://qianxunjuhe.com)，同时保留第三方 API 和自定义模型渠道接入能力。

**[下载客户端](https://qianxunjuhe.com/downloads) · [图文使用教程](https://qianxunjuhe.com/guide/client-qianxun) · [版本发布](https://github.com/smkicat/qianxun-juhe/releases) · [安装说明](docs/desktop-install.md)**

## MyGo 新架构与 v0.2.4 的区别

**Windows v0.3.5 正式版使用全新的 MyGo 桌面架构。** [下载安装包](https://github.com/smkicat/qianxun-juhe/releases/download/v0.3.5/QianxunJuhe-v0.3.5-windows-amd64-setup.exe) · [核对 SHA256](https://github.com/smkicat/qianxun-juhe/releases/download/v0.3.5/SHA256SUMS.txt) · [更新日志与源码](https://github.com/smkicat/qianxun-juhe/releases/tag/v0.3.5)

| 使用场景 | v0.2.4 | v0.3.5 Windows |
| --- | --- | --- |
| 桌面架构 | Wails v2 | MyGo 独立入口，复用 React 创作界面与本机 Go 服务 |
| 启动 | 在 Wails 启动回调中加载工作区 | 窗口与工作区并行启动，标题栏显示进度，失败时弹出原生提示 |
| 协议插件 | 初始化时在工作区保存随包副本 | 复用已校验的 86 个随包归档，自装插件继续单独保存 |
| 剪辑插件 | 由整个编辑器刷新各面板 | 只更新发生变化的面板，单个插件渲染出错时其他面板可继续编辑 |
| 首次打开 | 使用原用户工作区 | 从空项目库开始，工程在安装目录的 `data/workspace`，浏览器配置在 `data/webview` |
| 登录 | 支持浏览器授权与复制链接 | 账户入口持续显示打开登录页、等待浏览器授权和完成登录的进度 |
| 侧栏 | 设置分区分别维护选中状态 | 首次打开首页可直接点击项目，问号按钮打开新手引导，浅深色和折叠状态均有选中高亮 |
| 外部工具 | Wails 版随包提供 CLI | MyGo 在 v0.3.3 补齐命令行工具，修复连接管理返回 403 的问题，详见 [MCP 接入说明](docs/desktop-install.md) |
| 媒体 | 原版组件目录 | 直接查看新目录、占用及剩余空间，按需确认下载深度捕捉组件 |
| 视频拆镜 | 手动剪辑和截帧 | 本机检测切点，支持修改时间、生成分镜表、子视频、代表帧和文字角标 |
| 本地视频处理 | 画布工具在浏览器中读取与处理视频 | 已入库视频由 Go 调用 FFmpeg 剪辑、裁切、截帧或分轨，预览按需分段读取 |
| 参考素材 | 先暂存本机文件再上传 | 从原件分段读取，合并重复上传，文件限流时按服务端提示短暂等待 |
| 时间线字幕 | 原生导出依赖 FFmpeg 字幕滤镜 | 随包 FFmpeg 缺少字幕滤镜时由 Go 使用系统字体绘制，支持竖屏及多条字幕同时显示 |
| 音乐 | 通用音频格式选项 | MiniMax 音乐请求 MP3、44.1 kHz、256 kbps，校验流式完成事件，断流时阻止保存残片 |

安装需要 Windows x64 和 WebView2。选择本账户可写的全新目录，建议使用空间充足的固态硬盘。新版不会迁移旧版登录、工程、素材、模型或缓存，旧版可继续单独使用。首次打开需要重新授权和配置自带渠道。**安装目录包含用户数据，请勿整目录删除或用旧版覆盖安装。** 如果要使用助手或 MCP，请使用仅自己可写的本地 NTFS 目录。

沿用千寻聚合原图标，工作台默认浅色并记住主题，画布保留独立设置。最小化进入任务栏，关闭窗口隐藏到托盘，通过托盘菜单退出。功能支持情况见 [80 项功能矩阵](planning/FEATURE_MATRIX.md) 和 [实测记录](planning/IMPLEMENTATION_PROGRESS.md)。

## 本地视频剪辑

从 v0.3.5 开始，Windows MyGo 版的画布直接用本机 Go 和随包 FFmpeg 处理已入库的视频。选中视频后，可从「视频处理」剪辑和裁切，或直接使用「关键帧截取」「音视频分离」。截帧输出 PNG，一次最多 30 张。分离结果包括无声 MP4 和第一条音轨的 WAV 文件，H.264 视频直接复制码流。处理时可在右上角取消。请为生成的视频和未压缩 WAV 留足空间。

画布、时间线和字幕预览使用本地分段读取。工作台和预览仍依赖 WebView2。未入库素材、浏览器环境和部分合成操作继续使用原有流程。

## 在本机自动拆镜

从 v0.3.4 开始，在画布选中已保存的本地视频，打开 **视频处理 → 自动拆镜**。先看检测结果，点击时间码可定位，输入秒数可移动切点，也可在播放位置添加或删除切点。想完全自己控制时，选择「手动标记」再重新检测。

确认后在画布右侧生成一张可编辑分镜表，每行连接一段带原片时间码的视频和一张代表帧。可以整组撤销或重做。可选的右上角文字只写入新片段和代表帧。原片保留，角标内容由创作者决定。

检测、转码、抽帧和角标由本机 Go 与 FFmpeg 处理，WebView2 负责界面和预览。适合硬切，渐变或闪光可能漏检或误判。每次处理 0.25 秒至 30 分钟的视频，最多 64 段，每段至少 0.25 秒。输出 H.264 MP4、首条音轨（如有）和 JPEG，转码时需留出临时空间。文字角标目前仅支持 Windows，使用已安装字体。

## Windows 实测性能

### v0.3.5 本机视频处理

同一台 Windows 电脑使用 6 秒、1280×720、30 fps 的 H.264 有声合成片。每项各测 3 次，表中为中位数。

| 操作 | 原浏览器流程 | 本机 Go 与 FFmpeg |
| --- | ---: | ---: |
| 剪出 1.5 秒至 4.5 秒 | 5.524 秒 | 0.780 秒 |
| 保留 960×540 画面 | 7.259 秒 | 0.839 秒 |

旧流程用 Chrome 运行画布现有的 FFmpeg WebAssembly 工具，本机流程包含探测、转码和输出校验。两者都使用 H.264、veryfast、CRF 20 和 AAC。计时不含素材入库和画布绘制。结果只反映这台电脑和测试片段的处理差异，不能用来预测菜单速度。复测见[测量脚本](scripts/measure-video-edits.py)。

### v0.3.3 减少重复写盘

同一 MyGo 测试程序使用 v0.3.2 的前端与插件，在一台 Windows 电脑上交替测试旧的逐包写盘方式和新的内存复用方式。每种方式各建 3 个空工作区，每个工作区重开 1 次。表中为到达首页的中位时间。

| 工作区 | 逐包写盘 | 复用随包插件 |
| --- | ---: | ---: |
| SSD 首次创建 | 2.02 秒 | 1.71 秒 |
| SSD 重开 | 1.77 秒 | 1.36 秒 |
| 机械硬盘首次创建 | 18.33 秒 | 13.59 秒 |
| 机械硬盘重开 | 1.97 秒 | 2.12 秒 |

机械硬盘首次创建快了约 4.74 秒，重开慢了约 0.15 秒。小样本受磁盘缓存与系统负载影响。新方式下单独启动 Go 服务、完全不创建 WebView2 窗口，机械硬盘首次创建仍需约 3 秒。Go 负责文件读写、插件和原生媒体处理，工作台与画布仍由 WebView2 显示。

### Wails 和 MyGo 的菜单响应

同机对照使用相同的前端、插件和空工作区，以命中侧栏链接到项目库内容挂载为准。首次点击无反应曾由新手引导遮住菜单引起，现已改为手动打开。下表不含完整屏幕绘制时间或大型工程加载时间。

| 前端与位置 | 宿主 | 首次至首页 | 重开至首页 | 重开后首次点项目 | 再次切换 |
| --- | --- | ---: | ---: | ---: | ---: |
| v0.3.5 · SSD | Wails | 1.633 秒 | 1.397 秒 | 34 毫秒 | 11 毫秒 |
| v0.3.5 · SSD | MyGo | 1.622 秒 | 1.323 秒 | 29 毫秒 | 11 毫秒 |
| v0.3.4 · SSD | Wails | 1.679 秒 | 1.388 秒 | 26 毫秒 | 11 毫秒 |
| v0.3.4 · SSD | MyGo | 1.714 秒 | 1.337 秒 | 27 毫秒 | 11 毫秒 |
| v0.3.3 · SSD | Wails | 1.655 秒 | 1.425 秒 | 31 毫秒 | 10 毫秒 |
| v0.3.3 · SSD | MyGo | 1.711 秒 | 1.343 秒 | 34 毫秒 | 10 毫秒 |
| v0.3.2 · SSD | Wails | 1.913 秒 | 1.661 秒 | 29 毫秒 | 12 毫秒 |
| v0.3.2 · SSD | MyGo | 2.073 秒 | 1.635 秒 | 31 毫秒 | 12 毫秒 |

每种宿主各运行 3 轮。同一版本的两种宿主共享 Go 业务服务和同一份安装包前端，跨版本数据来自不同批次。原始采样、机械硬盘对照、原生服务分段计时和复测命令见[实施记录](planning/IMPLEMENTATION_PROGRESS.md)。

本次 v0.3.5 测试里，MyGo 首次创建工作区到首页少用 11 毫秒，重开少用 74 毫秒。两种宿主在首次点击项目时相差 5 毫秒，后续切换的中位数相同。样本较少，无法据此断定更换宿主能明显改善菜单响应。

## 下载与安装

| 平台 | 分发方式 | 当前状态 |
| --- | --- | --- |
| Windows x64 | EXE 安装包，选择新的空目录 | [v0.3.5 正式版](https://github.com/smkicat/qianxun-juhe/releases/tag/v0.3.5)，已验证新装、启动、主题与组件检测 |
| macOS Apple Silicon / Intel | DMG 安装包；ZIP 用于应用内更新 | v0.2.4 预览版，两种架构均已构建，尚无真实 Mac 安装与交互验收 |

优先从[官网发布中心](https://qianxunjuhe.com/downloads)下载，macOS 默认选择 Apple Silicon（ARM64），Intel 用户可在下拉框切换。网络不畅时，可使用页面中的 GitHub 备用下载，并核对对应文件的 SHA256。

当前采用自由分发模式：Windows 没有付费发布者证书，macOS 未经过 Apple 公证，首次安装可能出现系统提示。安装步骤、系统依赖和数据目录见[安装说明](docs/desktop-install.md)。

## 第一次生成 AI 视频

1. **安装并打开客户端**，进入账号入口，选择登录千寻聚合。
2. **在浏览器完成授权**，返回软件即可使用账号支持的模型，无需手动粘贴千寻聚合 API Key。
3. **新建项目和画布**，选择视频生成能力，填写提示词；按模型要求添加图片或视频参考素材。
4. **选择模型与参数后提交**，在任务中查看进度，完成后预览、保存视频，再按需要进入剪辑和导出。

完整操作见[图文教程](https://qianxunjuhe.com/guide/client-qianxun)。模型调用按所接服务的规则计费；软件开源不代表第三方模型免费。

“等待浏览器授权”表示客户端仍在等待。请在浏览器核对授权码后确认，客户端会自动刷新。如果默认浏览器未打开，可以复制登录链接到 Edge、Chrome 等其他浏览器继续。请勿分享登录链接或授权码。取消或过期后需要重新发起。

## 当前能力

| 能力 | 说明 |
| --- | --- |
| AI 创作 | 在画布中组织提示词与参考素材，发起生成任务并保存结果 |
| 第三方接入 | 保留服务地址、API Key、模型和协议配置，可接入图片、音频等第三方服务 |
| 本地工作区 | 项目、素材和剪辑数据保存在本机；未登录也可编辑、剪辑和导出，不自动跨电脑同步 |
| 千寻账号 | 浏览器授权登录；查看积分余额、抵扣券余额、使用任务与财务记录 |
| 安装与更新 | MyGo 首版在空目录安装，通过 SHA256 核对下载文件。应用内签名更新仍供旧版使用 |
| 桌面体验 | 默认浅色，可切换深色；Windows 关闭窗口隐藏到系统托盘，最小化进入任务栏 |
| 可选深度捕捉 | 首次使用时确认下载组件与模型，展示下载量和空间需求；普通视频生成无需安装 |

千寻登录授权持续保留，直到退出登录、修改账号密码或撤销授权。项目保存在本机并不意味着模型推理全部离线：使用在线模型时，提示词及所需参考素材会发送给所选服务。

MyGo Windows 已在空工作区验证项目保存与重开、视频拖动播放、浅深色切换、组件检测和空间统计。登录交互使用模拟服务验收。旧版的 1080p 深度处理记录见 [Windows 验收记录](planning/WINDOWS_ACCEPTANCE.md)。新版尚需验证真实账号、模型推理和同系列更新，详见[功能矩阵](planning/FEATURE_MATRIX.md)。

## 源码和实施状态

千寻聚合基于 [glanderness/BeefTV](https://github.com/glanderness/BeefTV) 在历史提交 [`2327ee2d80282b10dd8bef0f26b48990d46f5c3b`](https://github.com/glanderness/BeefTV/commit/2327ee2d80282b10dd8bef0f26b48990d46f5c3b)（v1.7.26）发布的 MIT 许可代码二次开发，在本仓库 `main` 上独立维护，开发起点为该固定历史提交。

本版另按 [v1.7.27 历史 MIT 提交](planning/SOURCE_PROVENANCE.md) 合入音乐格式和流式交付修复。后续受限版本仅作功能对照。千寻聚合独立维护桌面宿主、账号与工作区集成，使用 [MyGo](https://github.com/egoist/mygo/tree/v1.0.0-beta.11) 作为 Windows 桌面框架。感谢原项目和依赖库的贡献者。

- [完整实施方案](QIANXUNTV_PLAN.md)
- [实施记录](planning/IMPLEMENTATION_PROGRESS.md)
- [完整功能矩阵](planning/FEATURE_MATRIX.md)
- [最新版功能对照](planning/LATEST_UPSTREAM_COMPARISON.md)
- [Windows 实际验收](planning/WINDOWS_ACCEPTANCE.md)
- [来源与许可证记录](planning/SOURCE_PROVENANCE.md)
- [打包发布与下载中心方案](planning/SIGNING_RELEASE_PLAN.md)

## 本地开发和构建

前端使用 **React / TypeScript / Bun**，本地后端使用 **Go / SQLite**。MyGo Windows 客户端使用 [独立模块](backend/cmd/desktoplab/go.mod) 声明的 Go 1.27.3。准备 Bun 1.4.5、Node 24.15.0 官方发行版、Python 3.12 以上、PowerShell 7、UCRT64 GCC 与 binutils、NSIS 3 和 WebView2。

```powershell
git clone git@github.com:smkicat/qianxun-juhe.git
cd qianxun-juhe
cd web
bun install --frozen-lockfile
cd ..
python scripts/build-mygo-windows.py
```

脚本准备经校验的媒体组件、协议插件和 Agent 运行时，运行原生 WebView2 测试并在空目录静默安装验收。产物为 `dist/QianxunJuhe-<版本>-windows-amd64-setup.exe`。[MyGo Windows 工作流](.github/workflows/mygo-windows.yml) 将安装包、同提交源码和 SHA256 校验文件上传至 GitHub 草稿，验收后发布。

原有 Wails Windows 和 macOS 双架构构建保留在 [原工作流](.github/workflows/release-desktop.yml)。MyGo 客户端不通过旧版更新器推送。

本地调试数据放在 Git 忽略的 `.local/` 下。不要提交真实账号凭据、API Key、数据库、生成媒体或安装产物。

## 品牌素材

官网原始 Logo、透明图标、浅深主题字标、多尺寸 ICO 和 PNG 均保存在 [品牌素材目录](assets/brand/qianxun-juhe/README.md)，可用于客户端、网站及其他界面。Windows 可用 `scripts/export-qianxun-brand.ps1` 重新导出。

软件和网站小图标只使用桥梁无限符号，不包含中文字标。MyGo 版主程序为 `QianxunMyGo.exe`，使用独立应用身份。

## 许可证

保留 [MIT LICENSE](LICENSE)、[第三方声明](THIRD_PARTY_NOTICES.md)及各依赖的许可证。历史上游来源名称和版权声明不属于产品界面品牌，仍按相应许可保留。媒体工具和其他打包组件适用各自许可，不能仅凭根目录 MIT 声明推断全部分发物的许可。

适用 MIT 的历史代码允许商业使用、修改和分发，须保留原版权及许可声明。FFmpeg、模型和其他第三方组件继续遵循各自许可及对应源码分发要求；分发记录与源码获取方式见[第三方声明](THIRD_PARTY_NOTICES.md)，不将源码公开等同于全部二进制分发义务已完成。

## 反馈问题

请通过本仓库 Issues 提供软件版本、系统与架构、复现步骤及脱敏截图。勿公开账号凭据、API Key、私钥或含敏感内容的诊断信息。
