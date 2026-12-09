# Windows 本机验收记录

本机 Windows 安装、长期登录、真实视频生成/取回/播放/保存已完成。网关客户端媒体归档边界修正已发布；此记录不代表全部后续功能已融合或完整安全审计通过。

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
- v0.1.3 再次完整退出并重开后，仍显示已连接 fbadmin、15 个模型；本地纸船成片和项目缩略图保留。线上只读核对最新千寻TV凭据 `expired_time=-1`、状态启用，未读取或输出可用密钥。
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
