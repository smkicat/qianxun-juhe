# Windows 本机验收记录

本机 Windows 安装、长期登录、真实视频生成/取回/播放/保存已完成。网关客户端媒体归档边界修正已发布；此记录不代表全部后续功能已融合或完整安全审计通过。

## v0.2.1 未登录本地剪辑验收

- 使用独立数据目录 `.local/acceptance/v0.2.1-offline` 启动完整 Windows 构建，账号页明确显示未连接；未使用登录凭据或调用模型。
- 实际新建画布并显示已保存在本地，导入已有纸船视频，选择 2.04 秒片段并执行剪辑，生成新的连接视频节点。
- 新片段实际播放至 `0:02 / 0:02`，通过软件的下载按钮和 Windows 保存窗口导出 `.local/acceptance/v0.2.1-offline-trim.mp4`。
- 随包 ffprobe 实测 H.264、864×496、2.083333 秒、174851 字节。选择时长与编码时长的差异为帧时间边界；原视频和原有账号数据未修改。
- 测试结束通过匹配数据目录的 `--quit` 正常退出。云端三平台首轮构建成功，但仍须补齐应用内 v0.2.1 日志后重建；正式镜像、安装及应用内更新验收另记。
- 随后发现原生媒体组件未启用 PNG 所需 zlib，已用同一固定源码集补齐静态库并重编，实际 PNG 编码、解码及 ffprobe 元信息通过。使用修正后的原生工具运行真实 Chrome Sidebar 附件、范围、断点重试、账号切换隔离等 10 项测试、89 个断言通过；未产生模型请求。
- 最终运行时代码为 `71e1f1f0919b842cb457470dc87553920e584875`，云端运行 `48413838403` 的 Windows x64、macOS ARM64 与 Intel 三个平台均成功；Mac 仍仅是自动构建的预览包，未冒充真机验收。
- 同提交本机完整构建成功，安装器 120020069 字节，SHA256 `21ae0a28f0786b856488c80e96985198d75d4d4c17265185374e400bff9be4e6`；本机 ZIP 177394265 字节，SHA256 `266476f86c8e25f298a9f3fef5e35b9b6774e0befec2b01cd418a54d007de078`。云端编译器不同，正式下载以其实际哈希为准。
- 核心前端 3023 项通过、1 项可选媒体测试跳过；隔离套件按失败位置续跑，补齐 Playwright 本机浏览器、UCRT GCC 环境及 Windows 测试路径后逐段通过。真实新版浏览器媒体 Worker 2 项、9 个断言通过；真实 SQLite 恢复、重启后保留和回滚 3 项通过。可选完整时间线 Worker/原生编码用例仍按其环境开关跳过，未据此声称全功能覆盖。
- 后续测试提交仅修正验证夹具和本机测试可移植性，未改动已构建的运行时代码。候选源码包标注运行时与验证提交及非运行时文件差异；正式云端安装及应用内更新结果另记。

## 公开仓库与窗口关闭规则

- 自有公开仓库为 `https://github.com/smkicat/qianxun-juhe`，origin 使用 SSH，main 首次推送成功；原指定历史 MIT 提交仍为开发基座祖先。
- 已核对 GitHub SSH 官方主机公钥，SSH 认证返回 smkicat。历史扫描完成，十处历史匹配经核实为提交哈希、文件校验值、浏览器存储名称和本地测试 UUID；按固定历史指纹记录排除，没有按目录放宽扫描。
- 新开发构建在隔离的本地测试工作区运行。实际点击 × 后窗口从可见窗口列表消失，原进程保留；再次启动相同工作区时第二实例退出码 0，并恢复同一主窗口和进程。
- 实际点击最小化后，Windows 确认窗口处于 minimized 状态；显式 `--quit` 正常结束测试实例。已有安装版和账号状态未被本次隔离测试修改。
- 窗口关闭、托盘不可用、显式退出不打开数据库、工作区实例隔离及既有保存/关闭回归通过；原生开发构建通过。安装器增加显式退出请求并移除默认强杀，但新的正式覆盖安装、Explorer 重启和完整更新流程仍待后续验收。
- 本轮没有新增付费模型调用。

## v0.1.6-dev / v0.1.7-dev 品牌、图标和侧栏

- v0.1.6-dev 已静默安装成功：窗口和桌面入口显示「千寻聚合」；浅深主题、清晰的独立更新日志、浅色新建项目按钮已在真实窗口确认。账号仍为已连接状态，三个既有项目保留。
- 官网原始 JPG SHA-256 仍为 `0cb9cc708eb7a22dbbd52416d3a8dbf527d9198e3cab463320a1b525a797fa80d`。最终素材按原像素去白底，不重画桥梁或中文字形，保存在 `assets/brand/qianxun-juhe`，另有 ZIP。
- ICO 为 32 位透明图标，目录校验确认 16、20、24、32、40、48、64、128、256 九个尺寸，数据偏移和长度有效，文件 73086 字节；仅桥梁无限符号，不含文字。
- `qianxun-juhe.ico` SHA-256 为 `0f87455e53294436fa8b694d5331f7fd985253ff3c594746a2ea3d2d1b5ef76b`。网站 `/favicon.ico` 和 `/branding/qianxun-favicon-20261210.ico` 实际下载校验一致；只替换独立静态图标，运行程序仍为并发工作已发布的 `taiyi.699293f3f61a`。
- v0.1.7-dev 已在安装目录运行验证：侧栏只留中文字标；PanelLeft 图标可收起及展开侧栏；Windows 任务栏图标为无文字透明符号。
- 系统托盘图标在 Windows 右下角「^」区域可见。右键菜单实际显示「打开千寻聚合 / 隐藏到托盘 / 退出千寻聚合」；窗口隐藏后进程仍运行，单击托盘图标使相同窗口 ID 重新显示。最后通过正常窗口退出关闭进程。
- 托盘只在原生窗口就绪后启动；正常退出移除托盘；右上角关闭仍正常退出，可通过托盘菜单明确选择隐藏。Windows 以外的平台保留原行为，本轮不声称 macOS 托盘已完成。
- 前端最终类型检查、26 项相关合同测试、完整媒体 Vite 构建通过。`go test -p 2 ./cmd/desktop -run '^TestSaveOwnedMediaClearsContextOnShutdown$' -count=1` 通过，覆盖托盘清理及关闭后的保存上下文失效；外观公开投影检查通过。
- Windows Wails 构建通过。安装包 `QianxunJuhe-v0.1.7-windows-amd64-setup.exe` 为 646428481 字节；首次打包扫描大量运行时依赖较慢，停止后以详细日志重新打包成功。日志 `.local/tray-installer-verbose.log`。它仍是未签名本机验收包，没有公开发布。
- 最终完整安装包静默安装退出码 0，注册信息显示「千寻聚合 / 0.1.7」，安装后 EXE 和 ICO 分别与构建物校验一致。安装包 SHA-256：`0562c37942b3fa8ebf249732a497704e086406d94b31caf4e81b1d7d7122b6b1`。从正式安装目录重新启动后仍显示 `v0.1.7-dev`、已连接账号和「退出登录」入口，最终保持浅色和展开侧栏。
- 没有退出账号、改动密码或新增付费模型调用。已有真实视频测试结果和本机文件保留。

## v0.1.4-dev 界面与第三方接入验收

- 已通过 NSIS 实际升级到注册版本0.1.4，退出码0；安装后的主程序170839040字节，与构建产物SHA-256相同。安装器594720504字节。当前保留的后续版本另记，不把开发包称为正式签名发行。
- 原生界面新增「账号与登录」页面，显示验收账号已连接和「退出登录」按钮；升级后没有重新授权。未点击退出、修改密码或撤销用户实际凭据。
- 从首页打开更新日志，在浅色和深色均观察到不透明面板与清晰正文；显示安装版本v0.1.4-dev，只列千寻TV自己的0.1.x记录。检查后恢复浅色。
- 模型配置的「添加模型服务」已恢复。实机打开原有编辑器，确认第三方兼容服务/OpenAI/Gemini/火山方舟预设、服务地址、API Key、手动模型，以及文本/图片/视频/音频分类。检查草稿已取消，没有保存虚假渠道或调用真实供应商。
- 第三方使用独立配置，千寻仍为默认内置渠道。当前千寻目录的生图/音频仍显示暂无模型；不把恢复配置入口等同于真实第三方生成已经验收。
- `bun run typecheck`通过；`bun test test/channel-settings-pane.test.tsx test/desktop-update-ui.test.ts test/local-workspace-bootstrap.test.ts test/model-service-presets.test.ts`：26通过、0失败。最终前端完整媒体构建通过；原生Wails构建通过。证据为`.local/third-party-ui-*.log`。
- Windows/CGO `go test -p 2 ./internal/workspace -run '^TestProviderConfigEncryptsLegacyConfigAndBackupAndRestores$' -count=1`通过，验证临时目录内自定义配置加密与恢复。
- Windows/CGO `go test -p 2 ./internal/app -run '^TestCustomRelayOnlyInjectsBeefAPIKeyForExactConfiguredOrigin$' -count=1`通过，验证托管凭据只用于精确绑定源、其他来源保留其独立凭据。首次该测试在SQLite临时文件清理时因未关闭句柄失败；只补齐该测试的连接清理后重跑通过，未更改密钥注入实现。
- 本批没有新增付费视频或其他真实模型调用；最新版功能对比见[单独记录](LATEST_UPSTREAM_COMPARISON.md)。

## 已完成的安装与媒体验证

- 基础：指定 MIT 提交 `2327ee2d80282b10dd8bef0f26b48990d46f5c3b`，客户端独立仓库 `main`。
- 已通过真实 NSIS 安装器安装 v0.1.0 开发版，安装器退出码 0；已启动原生 Wails 客户端。
- 安装位置：`%LOCALAPPDATA%\Programs\QianxunTV`；用户工程目录：`%APPDATA%\QianxunTV`。
- 已核对安装后主程序、Node、FFmpeg、FFprobe 和 CLI 与构建产物 SHA-256 相同。
- 已在客户端画布导入并播放 4 秒、640×640 H.264 本地测试视频，播放到结尾；重启后项目和缩略图保留。这是合成本地样片，不能作为真实模型生成验收。
- 内置媒体运行时测试通过：无系统 FFmpeg 时 HEVC 处理、无系统 FFprobe 时读取元信息、拒绝把播放列表地址作为本地探测输入。
- 原生界面的实际保存、真实生成视频直连取回与播放已完成，详见下方最终视频记录。

## 本轮追加要求

- 工作台默认浅色，保留深色切换和已有明确偏好；画布主题独立。官网原 Logo 保持原色，已移除画布上的反色滤镜。
- Windows 标题栏随工作台/画布实际主题切换，启动背景使用浅色。
- 登录不再设置 24 小时强制到期。客户端确认凭据已持久化后，服务端启用长期可撤销凭据；授权码和未确认凭据仍只有 5 分钟有效期。
- 每次使用千寻TV凭据请求时，服务端读取账号当前认证版本和状态。远程修改/重置密码、账号禁用、撤销授权或客户端退出后，旧凭据不能继续调用。
- 凭据绑定通过不可编辑的密钥标识识别，修改 API 令牌显示名称不能绕过认证版本校验或阻止退出撤销。
- 客户端原有 AES-GCM 本地加密保存继续保留。工作区密钥文件必须随用户目录保护，不能把加密等同于硬件绑定。
- 付费验收范围：仅一次真实成功视频任务，本次总费用上限 ￥5；该任务实际额度折合约 ￥1.87。首次被参数校验拒绝的请求未进入上游调用与计费。

## 已观察的定向检查

- 客户端 `bun test test/canvas-theme-isolation.test.ts --timeout 30000`：5 通过、0 失败。第一次默认 5 秒超时发生在既有文件读取测试，机器负载下降后重跑通过。
- 客户端 `bun run typecheck`：通过。
- Windows/CGO `go test -p 2 ./cmd/desktop -run 'TestDesktopAppOptionsUseLightNativeChrome|TestSaveOwnedMediaCancelReturnsNoError' -count=1`：通过。
- 网关 `go test -p 2 ./controller -run '^TestQianxunDesktop' -count=1`：通过，覆盖实际密码重置后旧凭据失效、退出撤销、授权码重放、过期、拒绝、轮询节流和跨站请求拒绝。
- 最终待发布源码的真实三库矩阵通过：SQLite 3.50.4、MySQL 5.7.44、PostgreSQL 9.6.24；包含密码重置、改名后的退出 HTTP 请求和撤销后拒绝旧凭据。证据为网关 `.cache/qianxuntv-persistent-release/staged-matrix-final.log`。
- 主题相关源文件设计检查无发现项；原生 v0.1.1 开发版已完整构建并通过安装器升级，退出码 0，注册版本 0.1.1；安装后主程序和 CLI 的 SHA-256 与构建产物相同。
- 已启动实际安装位置的 v0.1.1-dev：默认浅色、官网 Logo 原色、浅色原生标题栏均已观察；深色切换及标题栏同步有效，并已恢复浅色。原有本地项目和缩略图在升级后保留。
- 认证依据：[OWASP ASVS 5.0.0](https://asvs.owasp.org/)、[Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)、[Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)、[OAuth2](https://cheatsheetseries.owasp.org/cheatsheets/OAuth2_Cheat_Sheet.html)。本记录不声称完成整份 ASVS 的认证或审计。

## 实际授权与重启验证

- 长期登录服务端已上线：`taiyi.85690c495db7`，前序版本 `taiyi.51fa7e2d58f0`。未变更数据库结构；复用并校验原有数据库恢复点 `20261209T035949927654Z-globalaiopc-integration`，未新增程序/源码备份。
- 发布包 SHA-256：`13842587a5f2853495d5bd42d8c50e7e0ec617275279812cde1da2fd0ad57900`。主站和视频入口健康，授权接口匿名访问受保护。
- 已用官网真实浏览器授权完成连接，客户端显示账号已连接并同步 15 个模型。关闭客户端、确认原窗口退出并重新启动后，模型配置页仍显示已连接；未重新输入密码或再次授权。
- v0.1.3 再次完整退出并重开后，仍显示验收账号已连接、15 个模型；本地纸船成片和项目缩略图保留。线上只读核对最新千寻TV凭据 `expired_time=-1`、状态启用，未读取或输出可用密钥。
- 已通过原生“下载”及 Windows 保存文件对话框导出本地 MP4，563808 字节，与导入样片 SHA-256 相同。此项是本地素材导出验证，不代表新生成视频。

## 待收尾

Windows 签名与 macOS 签名/公证尚未具备；当前安装包属于未签名的本机开发验收包。完整高级功能矩阵仍未全部完成。授权当前采用短时一次性设备授权事务与浏览器确认，尚未实现主方案设想的回环回调 + PKCE、系统凭据库及刷新令牌轮换；不能把当前长期登录验收称为整份授权安全目标完成。

## 视频接口联调

- 第一条本机请求被参数校验拒绝，未进入计费和上游调用。网关请求标识 `202612091318247057934238268d9d6vEFCrG06`，原因 `Unsupported video routing field: aspect_ratio`；本地任务 `1598793b7ac0fd25354fa2cf44627515` 保留用于排查。
- 客户端新增千寻专用请求映射：使用现有公开模型 ID、数字型 `seconds`、顶层 `ratio` 和显式布尔 `generate_audio`；不发送旧项目的 `duration` / `aspect_ratio`。时长及规格按能力范围校验，保留显式 false。
- 成片下载仅接受网关域名之外的上游 HTTPS 地址；签名地址失效时重新查询原任务的直连地址，不调用网关 `/content` 或备用归档下载。
- 定向回归通过：五个既有 Seedance 模型的请求形状、时长边界、旧参考图合同不变、网关媒体地址拒绝、同任务直连地址续期。日志 `.local/qianxun-video-wire-test.log`。
- 已安装 v0.1.2 后，升级到最终 v0.1.3-dev；NSIS 静默升级退出码 0，注册版本 0.1.3，已安装主程序与构建产物 SHA-256 相同，主程序 145211392 字节。最终安装器 `dist/QianxunTV-v0.1.3-windows-amd64-setup.exe` 为 569092856 字节。复用前端资源的首次增量构建未嵌入完整资源，已在安装前检查中拦截并重建，未安装该中间产物。
- 准备采用 `seedance-2-0-fast`、480P、16:9、5 秒。实时报价版本 5，示例 48038 Token、￥37/百万 Token，预计 ￥1.777406，总预算仍为 ￥5。

## 最终真实视频结果

- 唯一成功任务：`task_XI2BkVAgtXfXxLnseenc9yw1n7IhUdvE`；本地任务 `b8840e26768ea6a4a7e889555552acb8`；画布 `Jl7Mdf2GngWtl0q10GEzv`。
- 2026-12-09 21:33:44 提交蓝色折纸船文生视频；公开模型 `seedance-2-0-fast`，实际模型 `doubao-seedance-2-0-fast-260128`，480P、16:9、5 秒、关闭音频。上游完成约 21:36:20，网关任务 SUCCESS/100%。
- 实际任务额度 128329，公开状态的 quota_per_unit=500000、usd_exchange_rate=7.3，折算 `128329 / 500000 * 7.3 = ￥1.8736034`；此处未另行核对现金/券账本拆分，不声称全额为现金扣款。
- v0.1.2 未解析上游 `content.video_url`，导致生成成功后本地下载失败；v0.1.3 补齐该解析。21:55:32 在原生界面点击“取回结果”，查询同一个任务并完成恢复，没有再次生成。
- 结果 HTTPS 域名为 `ark-acg-cn-beijing.tos-cn-beijing.volces.com`。客户端拒绝千寻网关媒体地址和备用归档下载，不记录可用签名链接。
- 已在安装版播放到 `0:05 / 0:05`，观察蓝色纸船向右漂移；通过原生“下载”和 Windows 保存对话框保存到 `.local/qianxuntv-real-video-test.mp4`。
- 本机文件 776036 字节；内置 FFprobe 验证 H.264、864×496、5.041667 秒、无音轨。SHA-256：`36ef5dbfa4c92c156379f03b4e6700a4049d71e166c7e87875cf1e556d79111e`。
- 请求日志只观察到 21:33:51 一次成功 `POST /v1/videos`；恢复时 21:55:32 为同任务 GET；未观察到该时段客户端 `/content` 请求。恢复后任务额度仍为 128329。
- 发现既有全局归档流程另存了该成片（output/complete，776036 字节）；现有测试数据保持保留。已修正后续千寻TV视频请求，详见下节；没有通过新增付费任务验证该修正。

## 后续视频不落网关媒体归档

- 仅服务器已认证的千寻TV凭据发起 `/v1/videos` 时，跳过请求归档及媒体存储节点选择；普通 API Key 或伪造客户端请求头不能使用这项路径。任务归属、计费与可恢复查询仍保留。
- 任务私有 JSON 新增 `local_media_only` 标记，后台轮询重启后也跳过媒体归档；没有新增列或修改数据库结构。
- 从当时线上 `taiyi.85690c495db7` 的校验源码包出发，只修改 `service/request_archive.go`、原有测试文件、`model/task.go` 和 `controller/relay.go`；复用相同前端产物，没有部署本地其他脏改动。
- 精确发布源码执行 `go test -p 2 ./service -run 'TestQianxunDesktopVideoKeepsMediaLocal|TestRequestArchiveDatabaseMatrix|TestRequestArchivePreservesInputStreamAndConversationIsolation' -count=1 -v` 通过。SQLite 3.50.4、MySQL 5.7.44、PostgreSQL 9.6.24 全部通过，覆盖本机媒体标记持久化、轮询不写归档、原有跨节点视频归档及重复迁移。日志：网关 `.cache/qianxuntv-local-video-release/matrix.log`。
- 初次 MySQL 检查遇到专用测试数据库默认 latin1，导致原有中文夹具写入失败；将该专用测试数据库默认字符集设为 utf8mb4 后完整重跑通过，未修改生产数据库配置。
- Linux/CGO Go 构建通过。当前发布 `taiyi.9ea044520c31`，前序 `taiyi.85690c495db7`，发布包 SHA-256 `a4d49fff6c6c25ae52e5f7f517c46c1509f41d3986f3c319c872dc4fef59fd57`。
- 发布时确认无待处理任务/钱包操作；复用并校验既有数据库恢复点 `20261209T035949927654Z-globalaiopc-integration`。主站、视频入口和鉴权保护检查通过，未发布新前端资源，未新建备份或删除已有测试成片。

## v0.2.0 发布设施与安装验收

- 公开仓库已创建于 `smkicat/qianxun-juhe`，`origin` 使用该账号的 SSH 地址；SSH 返回账号 smkicat。分支为 main，提交身份为 qianxun / dev@qianxunjuhe.com。
- 云端构建运行 `48378911326` 已完成 Windows、macOS Apple 芯片和 macOS Intel 三个平台的原生编译与打包。附件保留在未公开的发布草稿；macOS 仅完成自动检查，仍为预览版，未声称真实 Mac 交互通过。
- 本机单命令 `scripts/build-qianxun-windows.cmd` 在提交 `94611933` 完整通过，包含 Node、插件、媒体运行时、NSIS 安装包和更新 ZIP。下载代理临时改用官方 Go 代理后成功，未更改系统配置。证据：`.local/windows-v0.2.0-one-command-final.log`。
- 本机安装包 154130739 字节，SHA256 `e8d011f9d970baadc8b99477c11a8595f980644141b5bfbd95fea60d5bfce174`；更新 ZIP 226897668 字节，SHA256 `16d9f07b63dfefefa1f5b185a49ff4a31075e0084f71fc3d8d0c75a94688adfa`。
- 从旧安装版升级到 v0.2.0 后，原生界面仍显示验收账号已连接和退出登录入口，四个本地项目及缩略图保留，未重新授权或增加模型调用。
- 已观察最小化进入任务栏；点击 × 后窗口隐藏；再次启动安装路径中的程序恢复同一窗口句柄，没有出现第二个工作区实例。没有通过重启 Explorer 实测托盘恢复路径。
- 已再次打开保存的纸船项目 `Jl7Mdf2GngWtl0q10GEzv`，实际播放至 `0:05 / 0:05`，观察纸船向右移动。没有提交新视频任务或新增费用。
- 程序保持运行时再次执行上述最终安装包，安装器退出码 0，原进程正常退出。验证了覆盖安装的显式退出路径；本轮后程序处于关闭状态。
- 官网 `/downloads` 已上线，当前如实显示尚无正式分发附件；视频节点具备独立静态目录、直接下载域名、范围请求和 5 GiB / 3 个版本的容量门禁。正式二进制、源码集合与签名更新清单尚待最后许可及媒体组件验证，不将空目录视为已完成公开下载或应用内更新验收。

## v0.2.1 构建与媒体回归

- 运行时源码提交 `c6a47f4fc87899ea9956c1544b6f7c540f54c862`。本机单命令正式构建通过，安装包 119808994 字节，SHA256 `1cdc965780af20206f83c357d84fc4fd821e6fe4879b976624d303fb153a620f`；更新 ZIP 177256019 字节，SHA256 `0fc101a8502ac41f65c082a11acad481a6fe1d46c9c4e72c01925f5024ed927d`。记录仅对应本机构建，不替代云端附件的校验值。
- 新组件 v0.2.1-2 的完整源码与原生/浏览器二进制均已放视频节点，并通过 GitHub 组件工作流发布；该组件 Release 不占用桌面 latest。镜像映射见 `release/media-runtime.json`。
- ESM 与 UMD core 均在本机实际执行 H.264、AAC、拼接和字幕烧录；Windows 媒体工具通过无全局 PATH 的 HEVC 转码与元信息回归。
- 项目现有 Playwright 回归在真实 Chrome 中运行通过：实际 Worker 合并取消后终止、重试成功，以及排队取消不会终止执行中的 Worker，共 2 项、9 个断言。证据 `.local/media-build/browser-worker-test.log`。该步骤使用临时测试页面和浏览器配置，没有用户账号或模型调用。
- 发现历史测试仍依赖原品牌、原内置域名及旧 CLI 文件名；仅修正测试数据和 SQLite 夹具连接释放。5 个后端包定向回归通过；原生 Windows 本地资源与 Creation 回归通过，30 项模型目录回归通过。保留旧第三方来源的协议与下载兼容断言，未放宽凭据接受源或修改生产认证、数据库结构。
- 镜像激活脚本验证错误签名、平台重放、文件损坏在切换前被拒绝；合法三平台激活及旧清单保留、重复覆盖拒绝通过。容量与保留边界验证通过。运行时私钥保留本机，不写入源仓库、安装包、服务器或 Actions。
- 云端 Windows 与 Intel macOS 已完成；Apple 芯片 runner 首次因 GitHub 容量限制未分配成功，已仅重试未完成平台。正式客户端更新与官网实际安装包入口继续按同一份产物验收，不提前填写为通过。
