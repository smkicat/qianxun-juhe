# 千寻聚合实施记录

主方案：[千寻聚合完整实施方案](../QIANXUNTV_PLAN.md)。功能状态：[功能验收矩阵](FEATURE_MATRIX.md)。

## 记录规则

按实际发生的操作更新本文件，区分规划、代码实现、测试通过和正式发布。本轮范围包括 GitHub 构建与正式发布，不购买签名服务。

## Windows MyGo v0.3.20 HappyWan 视频生成

[Windows 构建](https://github.com/smkicat/qianxun-juhe/actions/runs/52701161400)、[质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/52701150787)、[浏览器检查](https://github.com/smkicat/qianxun-juhe/actions/runs/52701150809) 和 [预发布校验](https://github.com/smkicat/qianxun-juhe/actions/runs/52702692159) 通过。已核对 GitHub 安装包、源码包及校验清单，确认源码归档提交一致。在独立 Windows 临时目录静默安装，检查了程序和页面中的百炼接口、模型设置、CLI、媒体组件与许可文件。见[发布记录](../release/published-v0.3.20.json)。

创作页与画布共用 HappyWan 视频设置。通过千寻聚合的百炼兼容接口提交，保存官方任务 ID 以供恢复。模拟接口覆盖任务创建、恢复、尾帧、混合素材和 Prime 4K HDR。未使用付费模型做线上生成测试。

## Windows MyGo v0.3.19 个人中心与邀请推广

邀请入口直接读取网关活动和当前设备所属账号的邀请数据。客户端使用相同的注册推广链接，按网关设置显示活动规则、邀请记录和奖励券。仅在活动开放且账号有邀请权限时展示分享操作。

[Windows 构建](https://github.com/smkicat/qianxun-juhe/actions/runs/50349126353)、[质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/50349108507)、[浏览器检查](https://github.com/smkicat/qianxun-juhe/actions/runs/50349108459) 和 [预发布校验](https://github.com/smkicat/qianxun-juhe/actions/runs/50355098733) 均通过。安装包和源码见[发布记录](../release/published-v0.3.19.json)。在 Windows 临时空目录安装，用隔离桌面测试窗口载入随包界面，通过现有设备授权读取线上邀请链接和记录并生成海报。没有迁移账号、发出邀请或触发奖励。浅色、深色、窄窗口及导出的海报使用测试数据，二维码均解码为同一预期链接。

个人邀请接口仅允许受信任的桌面界面访问。服务端校验设备和用户身份，按当前用户查询与脱敏，不开放管理员查询、合伙人分账或提现。设备换号、授权撤销、普通密钥、停用活动与暂停权限均有针对性检查。授权规则参考 [OWASP ASVS 5.0.0 V8](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x17-V8-Authorization.md) 的 8.2.1、8.2.2、8.3.1，以及 [认证](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)、[会话](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) 和 [授权](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) 指南。网关在 SQLite 3.50.4、MySQL 8.0.46、PostgreSQL 16.9 上执行 `go test ./controller -run '^TestQianxunDesktop(GrantSecurity|DatabaseMatrix)$' -count=1 -v` 通过。

## Windows MyGo v0.3.18 充值选中样式

将本机已验证的充值选中样式纳入客户端源码。金额和支付方式分别显示蓝框、底色与对勾，保留键盘焦点提示。已在浅色和深色模式下验证切换及悬停效果。

[Windows 构建](https://github.com/smkicat/qianxun-juhe/actions/runs/50333013677)、[质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/50332994661)、[浏览器检查](https://github.com/smkicat/qianxun-juhe/actions/runs/50332994489) 和 [预发布校验](https://github.com/smkicat/qianxun-juhe/actions/runs/50339575034) 均通过。下载并核对安装包、源码、校验文件和构建提交。用官方安装包在本机临时空目录安装，确认充值选中样式、组件、版本、原图标、媒体文件和 86 个协议包随包分发。临时目录已清理，未覆盖使用中的工作区。详见[发布记录](../release/published-v0.3.18.json)。

## Windows MyGo v0.3.17 客户端内扫码充值

发布后本机复核。使用官网已创建的 1 元支付宝待支付订单，在正式客户端的充值记录中选择「继续支付」，确认同一订单进入付款弹窗并显示倒计时。独立桌面测试窗口验证了二维码渲染、查单和再次打开，客户端取得的付款内容与官网截图中的二维码一致。未新建订单或实际付款。该结果仅验证已有订单，首笔客户端支付宝订单缺码原因仍未确定。

本机和源码另行调整了充值金额及支付方式的选中样式，保留通用按钮行为。选中时有蓝色描边、底色和对勾，切换与金额输入同步。此样式改动未包含在已发布的 v0.3.17 安装包中。

本版由 [GitHub Actions](https://github.com/smkicat/qianxun-juhe/actions/runs/50284171130) 构建。[质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/50284160002)、[浏览器检查](https://github.com/smkicat/qianxun-juhe/actions/runs/50284160049) 和 [预发布校验](https://github.com/smkicat/qianxun-juhe/actions/runs/50285737784) 通过。已核对安装包、源码与提交并完成 Windows 空目录安装，见[发布记录](../release/published-v0.3.17.json)。

从账号面板或画布余额入口打开扫码弹窗。Go 校验设备、金额、渠道和订单，网关沿用收银台的幂等下单、回调及主动查单。在隔离的 WebView2 窗口载入安装包界面，通过已有授权验证了两笔 1 元待支付订单的显示与刷新。微信付款码显示和重新打开通过。支付宝下单未得到已验证的付款码，原单查单确认为待支付，界面提示付款码不可用。支付宝出码与支付成功仅通过模拟测试。未扫码或扣款，未验证真实到账。

网关验证依据为 [OWASP ASVS 5.0.0 V8](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x17-V8-Authorization.md) 的 8.2.1、8.2.2、8.3.1，以及 [认证](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)、[会话管理](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) 和 [交易授权](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html) 指南。已验证未登录访问被拒绝、普通 API 密钥不能下单、订单归属校验、同一请求标识重试与过期授权拒绝。网关基于线上源码仅合入本轮改动，在 SQLite 3.50.4、MySQL 8.0.46 和 PostgreSQL 16.15 上执行 `go test ./controller -run '^TestQianxunDesktop(GrantSecurity|DatabaseMatrix)$' -count=1 -v` 通过。

## Windows MyGo v0.3.16 充值页与账户充值记录

本版由 [GitHub Actions](https://github.com/smkicat/qianxun-juhe/actions/runs/50278692998) 构建。[质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/50278681399)、[浏览器检查](https://github.com/smkicat/qianxun-juhe/actions/runs/50278681273) 和 [预发布校验](https://github.com/smkicat/qianxun-juhe/actions/runs/50281034564) 通过。安装包及源码信息见[发布记录](../release/published-v0.3.16.json)。

已部署网关只读查询。使用经校验的 GitHub 安装包在 Windows 空目录安装，点击「去充值」后在 Chrome 检查官网收银台、微信和支付宝选项及近期记录。另在独立 WebView2 测试窗口载入已安装的界面，使用已有设备会话验证生产订单的显示与刷新。未向全新安装迁移凭据，未创建新订单或付款。

客户端「账号与登录」及画布余额面板通过系统浏览器打开官网 `/wallet/checkout`。需同时上线网关的 `GET /v1/qianxuntv/connection?include_topups=true` 才能在客户端读取充值记录。该字段缺失时提示前往官网查看，不能按零笔处理。口径与官网收银台一致，限当前账号近 30 天最多 20 笔正式收银台订单。付款与结算由官网负责。

- 网关复用桌面设备校验和个人订单查询。按 [OWASP ASVS 5.0.0 V8](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x17-V8-Authorization.md) 的 8.2.1–8.2.3、8.3.1 核对功能、数据归属、字段范围和服务端授权。参考 [Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)、[Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) 与 [Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)。不在浏览器链接中传设备凭据，历史响应禁止缓存。未进行完整安全认证。
- 在隔离数据库中设置测试连接，执行 `go test ./controller -run '^TestQianxunDesktop(GrantSecurity|DatabaseMatrix)$' -count=1 -v`，SQLite 3.50.4、MySQL 8.0.46、PostgreSQL 16.15 通过。覆盖未授权、普通 API Key、改密失效、伪造用户参数、其他账号、过期和模拟渠道订单。测试容器已移除。
- 桌面 Go 测试验证身份与设备不匹配、异常金额、空记录、缺失字段及收银台目标地址。前端类型检查、账户面板和浏览器测试通过，覆盖读取失败重试、待支付、返回刷新、支付成功和退出隐藏。官网充值页公开路径返回 HTTP 200，未进行生产支付或生产订单读取。

## 2026-12-13 · Windows MyGo v0.3.15 发布验收

[GitHub 发布页](https://github.com/smkicat/qianxun-juhe/releases/tag/v0.3.15) 对应提交 `8c3ec540079b10b3f089ec03e67b40fd8c667feb`。安装包和源码归档的校验值见[发布记录](../release/published-v0.3.15.json)。本次为 Windows x64 独立安装，保留原图标和许可文件，未使用代码签名证书。

- 在模拟账号目录中验证了 DeepSeek V4.1 Flash 可用、缺失、模型类型不符、切换账号、同账号保留手动选择。浏览器覆盖登录后首次读取失败再重试，未进行实际付费模型调用。
- [质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49089678884)、[导演工作台](https://github.com/smkicat/qianxun-juhe/actions/runs/49089678825)、[Windows 构建与安装](https://github.com/smkicat/qianxun-juhe/actions/runs/49089686568)、[预发布校验](https://github.com/smkicat/qianxun-juhe/actions/runs/49091806441) 通过。Windows 验收覆盖创建、编辑、重开、异常工作区和空目录安装。
- 从 GitHub 下载并核对安装包、源码和 SHA256 清单，验证归档提交、README、弹窗内容、86 个插件包、媒体组件和 CLI。临时解包目录已清理。未改动本机安装和用户项目。

## 2026-12-13 · Windows MyGo v0.3.14 发布验收

本次为 GitHub 分发，使用 [Windows 安装记录](../release/published-v0.3.14.json) 中的提交和文件摘要。v0.3.13 及更早的 MyGo 版需从 [GitHub 发布页](https://github.com/smkicat/qianxun-juhe/releases/tag/v0.3.14) 手动下载。Windows 安装包未签名，安装到新空目录，原项目留在旧目录。保留 Wails 更新源和 macOS 预览版。

- Go 仅选含有效 Windows 安装包元数据的正式版本。侧栏手动检查显示进度、最新版本或可重试的错误。发现新版先显示版本号、包大小和说明，确认后由系统浏览器下载。程序不会自行启动安装器。
- 本机临时 MyGo 窗口访问真实 GitHub 版本列表，手动检查和关闭「已是最新版本」通过。浏览器模拟检查失败、重试、发现新版、稍后再说和明确下载，覆盖浅色展开与深色折叠。没有向用户安装目录写入。
- 修正时间线回填函数更名和 8K 档位的旧测试后，[质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49085146553)、[导演工作台](https://github.com/smkicat/qianxun-juhe/actions/runs/49085146536)、[Windows 原生构建和全新安装](https://github.com/smkicat/qianxun-juhe/actions/runs/49085154597)、[预发布校验](https://github.com/smkicat/qianxun-juhe/actions/runs/49086277832) 均通过。本机从预发布页下载并解包安装器，核验 SHA256、原图标、86 个插件、媒体组件和 CLI。临时验收目录已移除。

## 2026-12-13 · Windows 本机界面验收与时间线修订（v0.3.14）

在当前源码上临时构建 Vite 资源与 MyGo 原生测试宿主。使用全新临时工作区、随包 FFmpeg 和 FFprobe、合成的 6 秒有声视频。测试程序退出后移除临时构建和测试工作区。本次没有替换已安装程序、读取用户工程或提交付费生成。

| 操作 | 实际观察 |
| --- | --- |
| 首页首次点项目、展开分组、进入剪辑 | 首页项目入口命中，能打开项目画布。剪辑窗口走本机分段媒体地址。 |
| 在剪辑窗口导出 ZIP 并生成新视频片段 | 通过实际菜单触发。新视频节点的资源 ID 和本机渲染任务的产物 ID 相同，区别于输入原件。 |
| 存储设置与主题 | 初始浅色，切换到深色。深度捕捉面板显示可用容量、尚未安装和下载入口。没有下载模型或运行推理。 |
| 分离音频、点击标尺与试听 | 首次准备音轨的临时样例收到 HTTP 400。登记音轨为独立资产并关联后通过。标尺 2 秒位置对应原片 2 秒，音轨使用本机分段地址，预览音量为 45%，静音视频后音轨继续播放。 |
| 分割后保存并重开剪辑弹窗 | 两个片段均引用 6 秒原件，第二段入点为 2 秒。两条字幕、视频静音与字幕隐藏保留。播放能跨过切点。 |
| 浏览器交互 | Ctrl 跨轨选择，锁定音轨不参与批删。撤销一次恢复两段。对重复点击、字幕导出失败、取消和关闭窗口的处理通过。 |

验证使用了 `backend/cmd/desktoplab` 的临时原生探针、`bun run typecheck`、改动文件 ESLint、时间线持久化和标尺的 10 个用例，以及 3 个浏览器交互用例。未验证长片漂移、变速、转场、真实上游调用、Mac 或目标剪辑软件导入。当前功能差异见 [功能矩阵](FEATURE_MATRIX.md)。

## 2026-12-13 · 本机渲染、工程包和第三方工作流（未发布）

- Windows MyGo 临时工作区使用随包 FFmpeg，导入约 7 MB 的合成片源。验证工作流插件启用、设置入口、新增 ZIP 和 SRT 保存接口。初次提交渲染时测试项目尚未建立，服务拒绝。建立有效测试画布后，使用含音频与字幕的 3 秒片段完成响度处理、MP4 编码和预览解码，产物为新的本机资源，尺寸为 640×360。未测实际响度偏差或真实工程中新增片段的完整交互。
- Go 用例覆盖同一原件被多次剪辑时只打包一次、时间码、独立字幕、原子保存保护、工作流上传授权边界和 8K 声明。前端完成类型检查、静态检查和相关用例。两处旧断言涉及工具菜单与保存状态，按新入口调整后定向通过。没有重新做 Wails 性能对照。
- 第三方工作流未使用真实密钥调用。未验证实际 AI 超分、智能擦除、混音分离、视频翻译或 8K 产物。尚未在 Final Cut Pro 上导入，未发布新安装包，也未修改现有安装。

## 2026-12-13 · 多画布、批次、助手快捷指令与剪辑（未发布）

- Windows 临时 MyGo 工作区实测首页进入项目、展开项目树、第 2 集排在第 10 集前、按集数筛选、整组归档与撤销。通过本机 API 核对恢复后根标记清空、子画布版本未变，侧栏新建第 11 集并打开顶栏搜索。没有替换本机安装。批量移动到文件夹与跨窗口编辑冲突仍待实机验收。
- 画布批量表、分镜和动作板复用现有调度器。仅确认过的条目在本窗口内有提交资格。浏览器以替身执行器核对导入的未确认任务不发送、明确容量拒绝后复用同一提交标识、排队中的提示词不被后续改动替换。并发值按画布限制，跨窗口仍由服务端仲裁。未使用真实模型，也未把未知提交或普通 429 当作可安全重发的信号。
- 浏览器验证创建本机快捷指令并回填草稿，宽高锁定后宽度改为 1280，应用结果为 1280×1280。未改动图片生成服务的像素限制和计费。
- 剪辑复用本地历史栈，轨道收紧与波纹删除使用片段时间码，无需重新编码。真实成片和字幕对齐仍须在保存前预览。

## 2026-12-13 · 最近项目、状态筛选和撤销归档（开发版）

项目页复用工作区分组，生成封面时只扫描同组画布。左侧栏最多显示五个最近项目，点击打开其中最近更新的画布。进行中数量包括排队与运行中的本机任务，待确认数量来自短剧候选资产，不代表助手审批。状态单独获取，不阻塞项目卡片显示。短剧列表把按项目反复读取章节、画布和资产改为分批查询数量。

Windows 全新临时工作区中，首页首次点击「项目」进入项目库，两个同组画布在侧栏只显示一项。首次把撤销放在短暂消息中，实机无法点击，改为列表上方可关闭的提示。再次归档并点击「撤销归档」，项目恢复为 active，修订号递增，列表同步更新。SQLite 用例核对了跨用户计数隔离、关联画布任务、待确认资产与过期撤销冲突。未改表结构，未验证真实长任务和窄窗口。

## 2026-12-13 · 助手联网查资料开发版（未包含在 v0.3.13）

在画布助手接入明确确认的单次资料查询。只发送单独填写的查询与固定检索要求，不附带会话、选中素材、画布或工具执行权限。引用和摘要在弹窗内显示，用户自行选择是否复制。复用 Responses 渠道，不自动降级或重发。

浏览器模拟已配置渠道验证了确认前没有请求、确认后一次请求发往所选渠道、SSE 完成事件、行内和列表来源链接、拒绝危险链接。类型检查、助手检索用例与 Windows 原生导航规则检查通过。未使用真实模型额度，未实际弹出外部浏览器。原视频重拍控件也复用此入口，但旧重拍流程未恢复成独立工具。

## 2026-12-13 · 版本对比开发版（未包含在 v0.3.13）

视频版本由静态封面改成可播放预览。前两个版本随对比窗口加载，其余按需打开。在本机浏览器中渲染对比窗口并载入两段测试视频，从第一段的 1.125 秒对齐第二段，点击 B 版后主版本回调、定位回调均收到 B。未验证跨窗口保存，未接入自动审片。

## 2026-12-13 · Windows v0.3.13 正式发布

[正式版与源码](https://github.com/smkicat/qianxun-juhe/releases/tag/v0.3.13) 对应提交 `23f5fc2a394ec45336896541c6cd8fc9582e9eed`。[安装与文件记录](../release/published-v0.3.13.json) 包含安装包和源码的 SHA256、主程序和 CLI 摘要。GitHub [Windows 打包](https://github.com/smkicat/qianxun-juhe/actions/runs/49069851413)、[质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49069841021)、[导演台](https://github.com/smkicat/qianxun-juhe/actions/runs/49069840992)、[预发布](https://github.com/smkicat/qianxun-juhe/actions/runs/49070929911) 与[转正式版](https://github.com/smkicat/qianxun-juhe/actions/runs/49071055505) 均已成功。GitHub Windows Server 2022 执行空目录安装及原生窗口创建、编辑、重开和无效工作区检查。本机只解包验证了文件清单、原图标、媒体组件、86 个插件、18 个助手文件与许可声明，临时目录随操作清除，未替换用户安装。没有发起付费生成，未重复双宿主测速。

[下载中心](https://qianxunjuhe.com/downloads) 的两个 Windows 链接分别为本站镜像和 GitHub。镜像完整读取及 Range 206 均通过，目录摘要为 `1853719ff5188dc48ca0393171c0071bf949eeff8d79b6e81b06e83f77099be9`。核对部署锁、运行进程、符号链接、原版更新源和文件清单后，移除 v0.3.12 的 2 个旧分发文件共 238,846,122 字节。分发站保留 2 版，v0.3.13 两个文件 238,891,602 字节，v0.2.4 七个文件 1,017,406,739 字节。含组件的整个分发目录共 2,693,551,861 字节。Mac 仍为 v0.2.4 预览版。网站通用升级提示未随本次桌面发布部署。MyGo 应使用新目录，不迁移旧数据。

## 2026-12-13 · Windows v0.3.13 候选

合并创作工具入口、项目角色配音和音视频分离。角色卡可以在配音音色与视频参考样本间选择，音频生成和重试不再附带形象图和人物设定。Windows 本机用已有 `TestDesktopVideoShots` 验证双音轨视频分离后视频码流保持原样，两个 WAV 分别约 3 秒和 2 秒。角色声音用例验证台词、表演指令、样本及不兼容音色。未调用在线生成或翻译服务。原有前端检查仍要求技能库跳转首页，已改为检查本地技能入口和示例市场隔离。

## 2026-12-13 · 恢复工作区工具（开发版）

从现有 BeefTV 基座恢复任务、技能和插件页面及视频剪辑入口。全新 Windows MyGo 临时工作区中依次点击三个侧栏入口，确认页面和高亮切换、插件列表有数据、内置技能另存后能从「我创建的」读到私有副本。工具栏用例和前端类型检查通过。未调用付费模型。插件安装确认、技能 ZIP 往返与媒体预览未做端到端操作，未发布新安装包。

## 2026-12-13 · Windows v0.3.12 正式发布与验收

[GitHub 正式版](https://github.com/smkicat/qianxun-juhe/releases/tag/v0.3.12) 与[发行记录](../release/published-v0.3.12.json) 对应源码 `34200ea18d5dc4e030c52147d79d1f7740eb7698`。Windows x64 安装包 SHA256 为 `7afe09c6c4fcdf9f90389b0d15f17f8f854228df5619ffffa9a37db4b27bbd84`。通过[质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49064710360)、[导演台](https://github.com/smkicat/qianxun-juhe/actions/runs/49064710497)、[Windows 构建和安装](https://github.com/smkicat/qianxun-juhe/actions/runs/49064727248)、[预发布](https://github.com/smkicat/qianxun-juhe/actions/runs/49065723154)和[正式发布](https://github.com/smkicat/qianxun-juhe/actions/runs/49065912103)。

Windows 构建机通过空目录安装、86 个协议包与 CLI 握手。原生窗口 `windows=ok sibling=ok` 覆盖项目卡片和编辑器顶部两个入口，重开后两张画布的修改和子画布名字已保存。首页首次点击、主题、深度组件检测、短剧定稿、视频选区、MP4 导出及无效工作区检查也已通过。本机验证安装包 SHA256、18,040 条清单、原图标、媒体组件、依赖声明、插件 CRC 和 18 个助手文件。未运行下载的安装器，未替换正在使用的应用，未登录真实账号、下载深度模型或发起付费生成。

[官网下载中心](https://qianxunjuhe.com/downloads) 两个 Windows 入口均已切换到 v0.3.12，安装包与源码镜像均经 HTTPS 全量 SHA256 和 Range 206 验证。目录清单 SHA256 为 `7a12d20d46b09be550b11787fa361bcd56adc37913a66484ef20e8b3688b0775`。检查清单、链接、更新源和文件占用后移除分发站 v0.3.10 两个文件 238,823,531 字节。保留 v0.3.12 两个文件 238,846,122 字节、v0.2.4 七个文件 1,017,406,739 字节，分发根目录全部文件共 2,693,506,391 字节。旧版签名更新源、GitHub latest 及两种 Mac 预览包仍为 v0.2.4。网站通用升级提示沿用旧版文案，MyGo 需新空目录和新数据。

使用同一套安装包前端运行 `python scripts/measure-desktop-navigation.py --ui <解包的 ui 目录> --runs 3 --reopen`，每种宿主各三个 SSD 空工作区。列依次为到达首页、后端、文档可交互、导航到首页挂载、首次点项目和后续三次切换，单位毫秒，各阶段可能重叠。MyGo 新建、重开中位耗时分别少 35 和 60 毫秒，重开首次点击多 1 毫秒，后续切换均为 14 毫秒。计时截止到内容挂载，未测完整绘制和大型工作区。

```text
wails fresh 1 2321 738 224 1907 29 14 16 13
wails reopen 1 1678 373 108 1369 27 11 15 14
mygo fresh 1 1804 798 533 1428 30 13 12 18
mygo reopen 1 1510 422 204 1172 29 13 15 14
mygo fresh 2 1780 797 527 1395 28 11 16 14
mygo reopen 2 1502 464 255 1146 27 13 14 16
wails fresh 2 1761 730 164 1443 31 13 17 12
wails reopen 2 1508 377 128 1186 29 14 16 15
wails fresh 3 1839 731 197 1493 28 11 11 14
wails reopen 3 1562 362 116 1265 28 10 13 37
mygo fresh 3 1849 798 514 1462 26 14 14 11
mygo reopen 3 1425 387 151 1085 32 13 15 13
wails fresh median_ms 1839 731 197 1493 29 13
wails reopen median_ms 1562 373 116 1265 28 14
mygo fresh median_ms 1804 798 527 1428 28 14
mygo reopen median_ms 1502 422 204 1146 29 14
```

## 2026-12-13 · 两处新窗口入口与画布副本

核对旧版画布菜单后，将顶部「切换画布 → 在新窗口打开」接到与项目卡片相同的 MyGo 接口。网页环境继续使用原有路径。原生标题栏优先显示画布名。修复同项目下重命名和创建副本只刷入页面缓存，另一个窗口无法及时读取的问题。

Windows 原生测试从「项目」卡片和顶部画布菜单分别打开独立窗口，验证同项目下的子画布改名、标题、重复打开、关闭和重启后名称保留。补充隔离工作区实测「复制画布」，从 Go 服务读回独立 ID、所属项目、名称与节点正文，原画布名称保持不变。前端类型、ESLint 及 16 个文件 151 项测试通过。

## 2026-12-13 · Windows v0.3.11 GitHub 发布

[GitHub 正式版](https://github.com/smkicat/qianxun-juhe/releases/tag/v0.3.11) 与[验收记录](../release/published-v0.3.11.json) 对应源码 `1b82ccfdc054b246d6cd7d4d15fc3d10f2165c08`。Windows 安装包 SHA256 为 `2812c28139533bf402126ffacb673e5294435034781ced311bb765e5af71c587`。通过[质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49062310766)、[导演台](https://github.com/smkicat/qianxun-juhe/actions/runs/49062310756)、[Windows 构建与空目录安装](https://github.com/smkicat/qianxun-juhe/actions/runs/49062328758)、[预发布](https://github.com/smkicat/qianxun-juhe/actions/runs/49063726182)和[正式发布](https://github.com/smkicat/qianxun-juhe/actions/runs/49063907383)。

原生 `windows=ok` 覆盖「项目」卡片多窗口入口。发布后核对旧版时发现画布内部的「切换画布」菜单仍调用浏览器弹窗，被桌面宿主拒绝。该版本可从项目卡片打开独立窗口，未将 v0.3.11 同步到官网下载中心。官网继续提供 v0.3.10，等待两个入口都通过验收后切换。

使用 v0.3.11 的同一前端执行 `python scripts/measure-desktop-navigation.py --ui <解包的 ui 目录> --runs 3 --reopen`。各阶段可能重叠，列依次为到达首页、后端、文档可交互、导航到首页挂载、首次点项目和后续三次切换，单位毫秒。

```text
wails fresh 1 2141 703 203 1774 26 11 16 14
wails reopen 1 1565 348 111 1234 33 13 14 14
mygo fresh 1 1854 787 539 1480 29 12 14 16
mygo reopen 1 1479 437 221 1140 28 13 14 19
mygo fresh 2 1810 747 507 1454 29 12 15 17
mygo reopen 2 1449 439 213 1120 26 12 13 18
wails fresh 2 1844 715 118 1475 28 13 13 15
wails reopen 2 1661 347 95 1341 28 13 12 10
wails fresh 3 1846 694 132 1470 28 11 15 13
wails reopen 3 1567 372 107 1234 28 13 13 21
mygo fresh 3 1786 768 485 1407 31 13 17 18
mygo reopen 3 1535 470 237 1177 26 13 16 15
wails fresh median_ms 1846 703 132 1475 28 13
wails reopen median_ms 1567 348 107 1234 28 13
mygo fresh median_ms 1810 768 507 1454 29 15
mygo reopen median_ms 1479 439 221 1140 26 14
```

## 2026-12-13 · 项目库请求计数与账号模拟回归

- 在 v0.3.11 同提交的 Windows WebView2 隔离工作区通过 API 新建 51 张空画布。打开项目库并搜索最早一张，通过资源计时记录实际详情请求。第一次读取 51 份，模拟窗口重新获得焦点后未变化时 0 份，从 API 修改最早一张画布的名称后只读取 1 份，搜索结果显示新名称。仅计画布详情，不包含摘要和其他资源请求。
- QTV-ACCOUNT-002、004 及 QTV-SERVICE-003 在 `internal/beefapi` 运行 12 个模拟用例，核对账号切换、设备断开、授权拒绝与过期、重启确认、账户页面地址和余额数据隔离。`bun test test/qianxun-account-overview.test.tsx` 两项通过，检查积分、人民币抵扣券、不可用值和四个记录入口。`TestRegisterDesktopCanvasAPIExcludesHostedOnlyRoutes` 通过，桌面注册路由没有暴露插件管理入口。未改动认证或结算逻辑，没有真实账号、站点撤销、改密或付费验收。
- 20 个模块 80 个 ID 中，72 项已有局部验证，8 项存在明确缺口。本轮已复测原先仅有历史证据的三个项目中的部分场景，尚未通过全部验收条件。

## 2026-12-13 · Windows 多窗口、保存与项目列表

QTV-SHELL-003 复用同一进程的本机服务和 WebView2 配置。独立编辑器只接收画布 ID，原生宿主构造固定路由。项目卡片和直接路由共用同一窗口归属检查。删除画布期间禁止其他窗口同时取得编辑权，关闭独立窗口或从托盘退出前检查保存结果。

- 初次联调发现显式保存成功后，旧自动保存计时器导致关闭检查误判。修复后只清除本次保存前已经安排且未被更新的计时器。若窗口仍有未确认改动则继续保留。
- 本机 Windows 隐藏窗口 `TestFreshDesktop` 从项目菜单实际创建第二个原生窗口，检查标题、重复打开、直接链接、删除互斥和模拟保存拒绝。在主窗口执行视频处理，分别改动主画布标题与独立窗口节点，关闭后取得视频产物，重启核对两项改动。隐藏窗口验证了窗口归属与数量，未验证操作系统前台抢焦点。
- 前端类型检查和 ESLint 通过。16 个测试文件共 151 项通过，含自动保存、操作日志、旧版本冲突和项目库读取。用 51 个模拟画布验证启动首批读取 50 个，随后只读取剩余一个，修改一个版本后仅重读这一份详情。
- Go `internal/app` 五个创建审批用例通过。并发执行同一已批准请求只生成一个任务，失败回滚、过期执行配置和后续手动编辑保护也已核对。未用真实账号发起付费请求，双窗口审批界面、Mac 和崩溃恢复待验收。
- 矩阵仍为 20 个模块、80 项，69 项局部验证、3 项历史记录、8 项明确缺口。

## 2026-12-13 · Windows v0.3.10 正式发布与验收

[GitHub 正式版](https://github.com/smkicat/qianxun-juhe/releases/tag/v0.3.10) 与[发行记录](../release/published-v0.3.10.json) 对应源码 `9bb635332ea3204894c7bc02d0ef9c0af5606648`。Windows x64 安装包 SHA256 为 `73cb50cd91fb2faf2861e0f6f564e4e1bd56e9b44d74b8584f2f711eeb6dc98a`。修正选区工具条后通过[质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49057194011)、[导演台](https://github.com/smkicat/qianxun-juhe/actions/runs/49057194009)、[Windows 构建和安装](https://github.com/smkicat/qianxun-juhe/actions/runs/49057209491)、[预发布](https://github.com/smkicat/qianxun-juhe/actions/runs/49058521797)和[正式发布](https://github.com/smkicat/qianxun-juhe/actions/runs/49058707468)。

Windows 构建机通过原生窗口创建、编辑、重开和无效工作区测试，含选区处理、尾帧保存、短剧定稿、主题切换、首页首次点击、组件检测和 MP4 导出。通过空目录安装、86 个协议包及 CLI 握手检查。本机核对下载包 SHA256、18,040 条清单、原图标、媒体组件、依赖声明、插件 CRC 与 18 个助手源码文件。补测前端类型、ESLint 及 5 个文件 33 项用例。另在 966 × 574 的窄窗口通过手动展开侧栏后按坐标点击项目、首页、项目的专项测试。未在本机运行下载的安装器、替换使用中的版本、登录真实账号、下载深度模型或调用付费模型。

[官网下载中心](https://qianxunjuhe.com/downloads) Windows 两个入口均为 v0.3.10，安装包与源码经 HTTPS 全量 SHA256 和 Range 206 验证。目录清单 SHA256 为 `a449c5bbd6156ff40d286bbc1438c903ae471443ed2cdb0cfdf1d86ab7245bcb`。核验目录、链接、更新源和使用情况后移除分发站 v0.3.9 两个文件 238,808,354 字节，保留 v0.3.10 两个文件 238,823,531 字节、v0.2.4 七个文件 1,017,406,739 字节。分发根目录全部文件共 2,693,483,724 字节。GitHub latest、Wails 更新源及两种 Mac 预览包继续保留 v0.2.4。网站通用升级文案仍有旧版提示，MyGo 要选择新空目录，不迁移旧数据。

使用安装包的同一前端运行 `python scripts/measure-desktop-navigation.py --ui <解包的 ui 目录> --runs 3 --reopen`。每种宿主各三个新 SSD 工作区，单位为毫秒。列依次为到达首页、后端、文档可交互、导航至首页挂载、首次点项目及后续三次切换。阶段可能重叠，最后四列以内容挂载为准。MyGo 新建和重开中位耗时各少 33 毫秒，重开首次点击均为 31 毫秒，重复切换 MyGo 多 2 毫秒。小样本不代表完整绘制或大型项目的速度。

```text
wails fresh 1 2577 744 125 2170 35 16 16 17
wails reopen 1 1547 366 64 1146 28 11 12 18
mygo fresh 1 1905 854 533 1457 33 21 16 15
mygo reopen 1 1524 456 218 1175 31 13 16 27
mygo fresh 2 1848 799 490 1411 37 12 13 17
mygo reopen 2 1519 484 289 1157 38 14 13 13
wails fresh 2 1938 696 114 1535 31 14 16 15
wails reopen 2 1552 378 107 1198 31 11 16 11
wails fresh 3 1910 743 122 1528 29 16 19 12
wails reopen 3 1718 433 143 1416 31 12 14 15
mygo fresh 3 1935 901 566 1475 34 13 14 21
mygo reopen 3 1505 474 204 1130 28 13 15 22
wails fresh median_ms 1938 743 122 1535 31 16
wails reopen median_ms 1552 378 107 1198 31 12
mygo fresh median_ms 1905 854 533 1457 34 15
mygo reopen median_ms 1519 474 218 1157 31 14
```

## 2026-12-13 · 选区工具条可点击范围

首次 GitHub Windows 构建在 `region-submit` 检查未通过，没有发布该候选。隔离窗口将视频放低到画布 y=365，复现可见高度 634 像素、按钮上缘 675 像素，按钮中心无法命中。已入库视频的工具条改为根据画布可见边界定位，空间不足时向上或移到侧面。按同样窗口与视频位置复测，点击坐标命中确认按钮，处理两处选区，保存新节点并确认没有覆盖已截取的尾帧。非桌面裁切保留原控制条。

## 2026-12-13 · 本机模型目录和渠道隔离复测

使用 v0.3.10 同提交代码，未发起真实模型请求，未修改网关、模型或计费配置。

- QTV-CATALOG-001 在 `internal/modelcatalog` 与 `internal/beefapi` 运行助手选型、目录协议、能力更新及切换账号测试，12 项通过。前端 `beefapi-catalog-matrix`、`channel-model-catalog`、`seedance-catalog-capabilities` 三个测试文件共 47 项通过。
- 补充模拟目录，分别输入 `seedance-2-0`、`seedance-2-0-fast`、`seedance-2-0-mini`、`seedance-2-5` 和 `openai-video` 端点。配置序列化再读取后，四项在视频模型列表中均可选。前端请求配置和显示名称使用公共 ID，Go 目录解析为 `openai-videos`。临时 Go 测试覆盖层验证助手按节点指定模型解析，目录外的未知 ID 不自动回退。实际账号的模型范围、工作流与真实生成待测。
- QTV-CATALOG-003 在 `internal/app`、`internal/providerpreset` 和 `internal/workspace` 验证助手模型目录、预设约束以及渠道重排、删除、重复 ID、跨工作区隔离，共 11 项通过。前端 `channel-relay` 六项历史宿主模拟用例通过，仍需验证新宿主真实网络边界。矩阵为 68 项局部验证、3 项历史、9 项缺口。

## 2026-12-13 · Windows 本机视频区域处理

QTV-MEDIA-005 新增全片固定选区，在已入库视频上执行实心遮挡、马赛克或周边像素修补。坐标来自显示方向，先与原片宽高比对，再向外扩至偶数边界。每次处理 1 至 8 个区域，单独输出 H.264 MP4，保留首条音轨。敏感信息请用实心遮挡。移动目标跟踪、自动识别、字幕翻译与云端处理仍待实现和验证。

- `go test -count=1 ./internal/handler -run '^TestDesktopVideoShots$' -v` 在随包工具上通过。使用 320 × 180 的三秒带声视频，首尾抽帧检查双区域、边缘像素、修补底色、马赛克色块与选区外画面。检查输出尺寸、时长、音轨、无效请求拒绝、取消清理和原片字节未变。
- 前端类型、ESLint 和四个测试文件 23 项通过。浏览器验证仅向本机发送一次处理请求。取消、服务拒绝或返回尺寸错误时，保留原节点和连接，不生成错误结果节点。
- Windows 原生 `TestFreshDesktop` 创建、编辑、重开通过。打开「视频处理 → 裁切与打码」，添加两处实心遮挡，按坐标确认提交按钮未被遮挡。读取保存的项目，检查新资源、原片引用、选区和结果节点与尾帧节点互不覆盖。PATH 只含系统目录，无模型调用。
- 功能矩阵与计划仍为 20 个模块 80 项，66 项局部验证、5 项仅有历史证据、9 项明确缺口。局部验证还需继续核对剩余场景。

## 2026-12-13 · Windows v0.3.9 正式发布与验收

[GitHub 正式版](https://github.com/smkicat/qianxun-juhe/releases/tag/v0.3.9) 和[发行记录](../release/published-v0.3.9.json) 对应源码 `40c0e8949489dfc575c9dabe3295b14ea75f0075`。Windows x64 安装包 SHA256 为 `a2a1222d0594854d12a14954fd5680992bf8f3fc988d1fd732d9363365bad145`。通过 [质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49051698811)、[导演台](https://github.com/smkicat/qianxun-juhe/actions/runs/49051698741)、[Windows 构建和安装](https://github.com/smkicat/qianxun-juhe/actions/runs/49051921086)、[预发布](https://github.com/smkicat/qianxun-juhe/actions/runs/49053000787) 和[正式发布](https://github.com/smkicat/qianxun-juhe/actions/runs/49053192043)。

Windows 构建机通过空目录安装、86 个协议包与命令行握手检查，三轮原生窗口均有 `nav=ok versions=ok`，重开可导出 MP4。本机下载并核对安装包、18,040 条清单、原图标、媒体组件、Go 依赖声明、插件 CRC 及 18 个助手文件。未运行下载的安装器、替换正在使用的版本、登录真实账号、下载深度模型或调用付费模型。

[官网](https://qianxunjuhe.com/downloads) 两个 Windows 下载入口均为 v0.3.9。镜像安装包与源码均经 HTTPS 全量 SHA256 及 Range 206 验证。目录清单 SHA256 为 `8c3a49c50a176394ad357c98b5b3279964250f8a3136b74f4acd3fab433f0315`。核对文件、更新源、引用和占用后移除分发站 v0.3.8 两个文件 238,780,669 字节，保留 v0.3.9 两个文件 238,808,354 字节、v0.2.4 七个文件 1,017,406,739 字节。分发根目录全部文件共 2,693,468,580 字节。Wails 更新源、GitHub latest 和两种 Mac 预览包仍为 v0.2.4。网站通用升级提示仍沿用旧版说明，MyGo 需新空目录和新数据。

使用安装包中的同一前端，运行 `python scripts/measure-desktop-navigation.py --ui <解包的 ui 目录> --runs 3 --reopen`。每种宿主各三个新 SSD 工作区，单位为毫秒，列依次为到达首页、后端、文档可交互、开始导航到首页挂载、首次点项目及后续三次切换。前几个阶段可能重叠，最后四列以内容挂载为准。与 Wails 相比，MyGo 新建工作区中位耗时多 70 毫秒，重开少 23 毫秒，重开后首次点击少 3 毫秒。小样本不能推断大型工程的显示耗时。

```text
wails fresh 1 2558 725 173 2184 28 16 17 19
wails reopen 1 1556 429 136 1216 31 11 15 15
mygo fresh 1 1926 891 542 1445 35 14 14 17
mygo reopen 1 1636 496 298 1285 28 12 16 27
mygo fresh 2 1930 856 555 1521 31 16 15 32
mygo reopen 2 1566 531 268 1165 30 14 15 23
wails fresh 2 1856 740 157 1481 33 14 13 26
wails reopen 2 1617 412 130 1287 30 13 14 28
wails fresh 3 1852 734 160 1466 29 11 17 27
wails reopen 3 1589 415 139 1290 31 11 14 11
mygo fresh 3 1859 830 509 1411 29 14 17 23
mygo reopen 3 1532 484 227 1163 27 14 14 29
wails fresh median_ms 1856 734 160 1481 29 17
wails reopen median_ms 1589 415 136 1287 31 14
mygo fresh median_ms 1926 856 542 1445 31 16
mygo reopen median_ms 1566 496 268 1165 28 15
```

## 2026-12-13 · 模板版本与搜索范围

- QTV-WORKFLOW-002 使用临时 Go 测试覆盖层和内存 SQLite，调用 `CreateUnitWorkflow` 创建 v2 实例，再以同一模板键保存不同定义的 v3。通过 `ProjectWorkflows` 重读，仍为同一实例、版本和修订号，六个步骤的 ID、顺序、输入、输出和状态保持不变。尚未验收用户确认升级、旧回执清理和撤销。
- QTV-AGENT-007 在 `agent-host` 运行 `bun test operation-bridge-search.test.mjs operation-policy.test.mjs`，2 项通过。Go 的无权限拒绝、受限工具发现、拒绝跨画布写入和只授权已核实引用 4 项通过。现有工作区与项目搜索读本机内容，未找到从助手发起受控网页检索并附可查来源的完整路径，保留为缺口。
- 原矩阵和迁移计划对齐 20 个模块、80 项。65 项有局部验证，5 项仅有历史证据，10 项存在明确缺口。以上按证据分类，不能换算为功能完成率。

## 2026-12-13 · 本机短剧工作台与主题切换验收

从「项目」打开短剧工作台，使用同一套角色和素材定稿操作。共享素材的定稿状态跨项目生效，旧版镜头列表按当前用户和项目过滤。旧镜头保留引用时的图片、角色设定与声音，当前角色卡仍展示最新设定。素材版本和更新时间有变化时拒绝过期的定稿或解锁请求。外部调用不能操作定稿。未增设数据表或迁移旧数据。

本机 Windows 实测浅深色切换约 250 毫秒后，按钮中心仍命中 HTML 根节点。仅设置过渡层忽略指针无效。MyGo 窗口改为直接切换主题，沿用原配色。桌面验收通过元素坐标检查侧栏和短剧工作台按钮，覆盖新建、编辑、重开三轮的定稿、解锁与第二个镜头定位。单独验证从空列表新建短剧和角色。未执行付费生成。

运行 `go test -json -count=1 ./internal/asset ./internal/project ./internal/repository ./internal/handler ./internal/app`，顶层测试 1,229 项通过、6 项跳过，涵盖旧版引用、跨项目隔离、外部调用限制和其他写入路径。跳过项涉及链接与路径别名、内置工具、HTTP/3 实际交付和完整业务集成。本轮修复测试退出时 SQLite 连接未释放的问题。前端类型检查、ESLint 和 17 个文件的 83 项测试通过。本机 `TestFreshDesktop` 在 PATH 仅含 Windows 系统目录时通过，包含无效工作区、主题、首击、组件、项目、视频及 MP4 导出检查。

## 2026-12-13 · Windows v0.3.8 正式发布与验收

[GitHub 正式版](https://github.com/smkicat/qianxun-juhe/releases/tag/v0.3.8) 的标签、源码和安装包对应 `aa1bfeaf74729be159075eae6589ad1ff03fc2d5`。已通过[质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49044276065)、[浏览器检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49044276082)、[Windows 构建与新装](https://github.com/smkicat/qianxun-juhe/actions/runs/49044294016)、[预览核验](https://github.com/smkicat/qianxun-juhe/actions/runs/49045259574) 和[正式发布](https://github.com/smkicat/qianxun-juhe/actions/runs/49045453508)。[发布与校验回执](../release/published-v0.3.8.json) 中的安装包 SHA256 为 `a6c1b206ceb67200925ed8f7e2aae9bee00208568a6865d78d726889a00ddf47`。

Windows Server 2022 验证随包媒体运行时、空目录安装、86 个协议包和 CLI 握手。原生窗口测试将 PATH 限制为 Windows 系统目录，移除媒体路径覆盖，时间线导出和解码通过。保留首页首击、主题、深度组件检测、拆镜、剪辑、大纲和创意建项目回归。本机下载未签名安装器并核对 SHA256、文件清单、原图标、媒体组件、依赖声明、插件 CRC 和清单及 18 个助手文件。未在本机运行下载的安装器或替换 v0.3.1。没有使用真实账号、下载深度模型或执行付费生成。

[下载中心](https://qianxunjuhe.com/downloads) 的 Windows 镜像及 GitHub 链接均指向 v0.3.8。安装包与源码均通过 HTTPS 全量 SHA256 和 Range 206 测试，目录清单 SHA256 为 `1dd7157452462365bd80613aba9b78452f625187e0e39c38d8b547a92f2610dd`。核对目录、引用、更新源和文件占用后，移除分发站 v0.3.7 两个文件共 238,776,017 字节，保留 v0.3.8 两个文件 238,780,669 字节、v0.2.4 七个文件 1,017,406,739 字节。分发根目录全部文件合计 2,693,440,889 字节。旧版签名更新源、GitHub latest 及两种 Mac 预览包维持 v0.2.4。官网下载页通用升级提示沿用旧版文案，MyGo 需安装到新空目录，不迁移数据。

### 双宿主同机对照

使用同一套 v0.3.8 前端，执行 `python scripts/measure-desktop-navigation.py --ui <解包的 ui 目录> --runs 3 --reopen`。SSD 三组空工作区，单位为毫秒。列依次为到达首页、后端、文档可交互、开始导航到首页挂载、首次点项目和后续切换。各阶段可能重叠，以页面内容挂载为准。MyGo 重开到首页的中位数少用 129 毫秒，首次点击项目多用 5 毫秒。用户感受到的完整显示时间还与绘制及工程大小有关。

```text
wails fresh 1 2091 667 95 1671 27 12 10 9
wails reopen 1 1590 384 122 1214 22 10 14 11
mygo fresh 1 1794 770 499 1415 24 9 11 12
mygo reopen 1 1566 445 212 1236 26 12 9 10
mygo fresh 2 1789 776 495 1411 27 13 9 12
mygo reopen 2 1461 437 214 1137 28 12 9 45
wails fresh 2 1823 688 116 1446 25 10 12 16
wails reopen 2 1596 372 113 1292 27 9 10 9
wails fresh 3 1917 664 128 1553 32 10 11 10
wails reopen 3 1559 355 78 1223 22 10 13 10
mygo fresh 3 1984 834 572 1626 22 12 10 13
mygo reopen 3 1457 447 183 1094 27 11 12 14
wails fresh median_ms 1917 667 116 1553 27 10
wails reopen median_ms 1590 372 113 1223 22 10
mygo fresh median_ms 1794 776 499 1415 24 12
mygo reopen median_ms 1461 445 212 1137 27 12
```

## 2026-12-13 · v0.3.8 时间线导出与转写预处理

v0.3.7 的原生剪辑与抽帧已经会查找安装包内的媒体工具，但时间线探测仍调用系统 ffprobe。在没有全局 ffprobe 时，合成片联测的本机渲染任务失败，提示“媒体探测依赖未安装”。转写前的音频转换也只查系统 FFmpeg。两处改用 mediatools 的统一解析和隐藏控制台入口。先前单独验证过的编码结果没有覆盖这条干净安装路径。

- 在 backend 执行 `go test -count=1 -v ./internal/handler -run '^TestDesktopVideoShots$'`、`go test -count=1 ./internal/mediatools ./internal/transcription ./internal/editing`，均通过。新增子用例清空系统工具搜索路径，以明确指定的随包工具读取 3 秒有声音视频、抽取 WAV 后重新探测，检查音轨、画面轨和时长。
- Windows 桌面程序及随包媒体工具放在同一临时安装布局中，移除媒体路径环境变量，PATH 只保留 Windows 系统目录。标准原生测试通过。新增时间线任务使用带字幕的 6 秒 H.264 样本，确认导出成功、输出来源不同、实际解码 640×360 且时长误差小于 150 毫秒。
- 另用临时测试夹具从首页输入创意，创建三镜分镜和引用草稿。将 6 秒合成视频按 2 秒和 4 秒拆分。未登记素材库的媒体以及缺少直接媒体引用的时间线分别被拒绝。补齐素材登记并确认画布版本后，用本地操作接口关联三个片段，修改第二镜对白，附加字幕轨，导出 640×360、24 fps MP4。完整播放到结束，时长 6,000 毫秒。新进程打开同一项目，验证六个节点、五条连线、修改后的对白、三段视频与字幕、草稿引用和可编辑画布。没有使用付费模型，未评价自动生成质量、字幕视觉效果或实际语音识别结果。

功能矩阵 80 项中 63 项局部验证、5 项历史记录、3 项待核实、9 项存在缺口。

## 2026-12-13 · Windows v0.3.7 正式发布与验收

[GitHub 正式版](https://github.com/smkicat/qianxun-juhe/releases/tag/v0.3.7) 的标签、源码和安装包对应 `039b1c1bc6a65b9036396a4c56de2b4e7f6f8a86`。已通过[质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49040912957)、[浏览器检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49040912956)、[Windows 构建与新装](https://github.com/smkicat/qianxun-juhe/actions/runs/49040928463)、[预览核验](https://github.com/smkicat/qianxun-juhe/actions/runs/49042112523) 和[正式发布](https://github.com/smkicat/qianxun-juhe/actions/runs/49042305937)。[发布与校验回执](../release/published-v0.3.7.json) 中的安装包 SHA256 为 `d3bbd58e921bb49da42f717a77ec6db8791aa285e4ba69059af149d949d93f65`。

Windows Server 2022 实测空目录安装、86 个协议包和 CLI 握手。原生窗口测试从四个测试工程起步，验证重开后从首页重复点击创建，同一创意只增加一个项目，画风、原文和分镜均可见。也覆盖首页首次点击项目、浅深色、CPU 深度组件检测、拆镜、剪辑、裁切、截帧、分离音视频和大纲。本机下载未签名安装器核对 SHA256、文件清单、原图标、媒体组件、依赖声明、插件 CRC 和清单，以及 18 个助手文件。没有执行下载的安装器或替换仍在运行的 v0.3.1，没有使用真实账号、深度模型下载或付费生成。

[下载中心](https://qianxunjuhe.com/downloads) 的 Windows 镜像及 GitHub 链接均指向 v0.3.7。安装包与源码均通过 HTTPS 全量 SHA256 和 Range 206 测试，目录清单 SHA256 为 `79962b3baee5804372b2607f763d6a55da406e96fb3b104ecfc2708dd7e9a408`。核对目录、引用、更新源和文件占用后，移除分发站 v0.3.6 两个文件共 238,747,149 字节，保留 v0.3.7 两个文件 238,776,017 字节、v0.2.4 七个文件 1,017,406,739 字节。分发根目录全部文件合计 2,693,436,243 字节。旧版签名更新源、GitHub latest 及两种 Mac 预览包维持 v0.2.4。官网下载页通用升级提示沿用旧版文案，MyGo 需安装到新空目录，不迁移数据。

### 双宿主同机对照

使用核验后的 v0.3.7 前端，执行 `python scripts/measure-desktop-navigation.py --ui <解包的 ui 目录> --runs 3 --reopen`。SSD 三组空工作区，单位为毫秒。列依次为到达首页、后端、文档可交互、开始导航到首页挂载、首次点项目和后续切换。阶段可能重叠，以内容挂载为准。重开后首次点击均为 24 毫秒。两个宿主的首页耗时比 v0.3.6 同机记录有所增加，非同时跑的两批样本不足以判断原因。

```text
wails fresh 1 2523 849 238 2136 22 11 15 9
wails reopen 1 1518 347 109 1193 26 10 9 9
mygo fresh 1 1800 810 558 1421 24 11 11 19
mygo reopen 1 1478 432 213 1134 24 9 11 16
mygo fresh 2 1824 785 573 1504 22 9 10 9
mygo reopen 2 1558 424 206 1228 22 10 9 12
wails fresh 2 1865 681 127 1487 23 9 9 10
wails reopen 2 1494 353 111 1195 24 9 11 11
wails fresh 3 1833 670 151 1472 26 13 11 10
wails reopen 3 1522 346 96 1207 24 11 10 18
mygo fresh 3 1805 801 504 1396 29 11 12 15
mygo reopen 3 1496 431 201 1154 25 10 11 24
wails fresh median_ms 1865 681 151 1487 23 10
wails reopen median_ms 1518 347 109 1195 24 10
mygo fresh median_ms 1805 801 558 1421 24 11
mygo reopen median_ms 1496 431 206 1154 24 11
```

### 同一提交的专项补测

- QTV-GEN-005。在 Chrome 临时挂载实际提示词优化面板，隔离模型目录和请求，用返回失败再成功的本地模拟服务。首次失败后原词“清晨的车站”保持不变。第二次成功也未提前替换，编辑结果再点「采用」才收到回填。未调用线上优化或反推。
- QTV-IMAGE-002。使用 320×200 合成几何图在 Chrome 浅深色模式分别挂载现有角度和打光面板。角度选俯拍、广角，确认得到水平 0°、俯仰 60°，重置恢复水平 45° 和标准视角。打光测试智能描述、手动轮廓光、亮度 51 和颜色 #ccaabb，重置恢复亮度 50，关闭回调生效。两类面板均只截取确认参数，没有提交生成。另在 web 运行 `bun test test/canvas-emotion-edit-plan.test.ts test/canvas-angle-dialog.test.ts test/prompt-optimizer-drawer.test.ts`，6 项通过。
- QTV-TIMELINE-005。在 backend 执行 `go test -count=1 -v ./internal/assistantturns ./internal/operations -run '^Test(TimelineReceiptReconstructionAndRealUndo|TimelineChangeCannotAuthorizeOtherDocumentDifferences|MultiwriteTimelineUndoChecksAllDocumentFields|ForeignOwnerCannotUndoOrReadScope|TimelineUpdatePreservesOtherFieldsAndRejectsUnauthorizedSources)$'`，5 项通过。隔离 SQLite 夹具验证助手回执重建、正常撤销、保护后续手工编辑、拒绝无关字段和其他用户操作。模拟存储验证非法素材引用不产生提交。未将此作为自然语言审批、真实模型剪辑或插件交付验收。
- 本次补测后 80 项中 62 项局部验证、5 项历史记录、4 项待核实、9 项仍有缺口。

## 2026-12-13 · v0.3.7 首页创意和结构化分镜

对应 QTV-SHELL-001、GEN-001、SKILL-003。首页保留空画布入口，新增从原文或模板创建画布项目。复用短剧画布的画风、原文、分镜、连线，生成可编辑的分镜提示词和助手引用草稿。未触发真实模型调用。五个模板给出拍摄和剪辑建议，没有执行原片分析、自动剪辑或成片导出。

在 web 运行 `bun run typecheck`、`bun run lint` 及以下命令，16 个文件共 95 项测试通过。

```sh
bun test test/project-chapter-storyboard.test.ts test/project-chapter-skill-runtime.test.ts test/project-chapter-task-recovery.test.ts test/storyboard-submission.test.ts test/chapter-asset-breakdown.test.ts test/canvas-character-reference.test.ts test/canvas-task-bind-cutover.test.ts test/canvas-workflow-builder.test.ts test/canvas-storyboard-context.test.ts test/canvas-storyboard-panel.test.ts test/canvas-storyboard-rows-parse.test.ts test/canvas-storyboard-assets.test.ts test/canvas-storyboard-references.test.ts test/agent-product-entry-retired.test.tsx test/canvas-local-new-project-bootstrap.test.ts test/home-dark-palette.browser.test.ts
```

- 自由创意加五套示例与四种导演风格共 24 种组合，逐一验证工程内节点 ID、画风快照、引用展开、镜头时长及模板内容。章节 rows 和模板 shots 都转换为可编辑的镜头。失败任务、有问题的镜头、无效时长及未知素材不会替换旧分镜。同名角色只保留名字，不猜选资产版本。
- 在 Chrome 以 1100、910、620 和 375 像素宽度检查首页输入和模板菜单。浅色与深色均已查看，未发生横向溢出。Windows 隔离测试使用本地媒体组件，原生窗口验证首次点项目、组件检测、视频加工、尾帧、大纲，并从首页连续两次提交同一创意。只创建一个项目，原文、画风、分镜均可见，两个引用均落盘。
- 另用临时桌面测试夹具在首次写入前模拟中断，以及写入成功后模拟回执丢失。两次重试各自只留下一个项目。第二个项目使用商品短片和纪实跟拍示例，重开第一个项目恢复其独立草稿。手动缩放后分镜表宽度从 415 变成 383 像素，重开时宽度仍为 383，左上角坐标均为 (388, 315)。临时测试未替代标准桌面回归。

真实线上模型出片、付费对话、两种 Mac 架构尚未验收。矩阵共 80 项，59 项有局部验证，5 项只有历史记录，7 项待核实，9 项存在缺口。

## 2026-12-13 · Windows v0.3.6 正式发布与验收

[GitHub 正式版](https://github.com/smkicat/qianxun-juhe/releases/tag/v0.3.6) 的标签、源码和安装包对应 `8817ff703d4f0d18f90ab1bb535841c465bc56fb`。已通过[质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49034395444)、[浏览器检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49034395473)、[Windows 构建与新装](https://github.com/smkicat/qianxun-juhe/actions/runs/49034410346)、[预览核验](https://github.com/smkicat/qianxun-juhe/actions/runs/49035623284) 和[正式发布](https://github.com/smkicat/qianxun-juhe/actions/runs/49035836769)。[发布与校验回执](../release/published-v0.3.6.json) 中的安装包 SHA256 为 `bc2fa240e7fdf5101411017af75d8c8b238af6f7d36d1f34a4feb3e098e41418`。

Windows Server 2022 通过空目录安装、86 个协议包核对、CLI 初始化和工具列表检查。原生测试覆盖首次点击项目、浅深色、CPU 深度组件检测、拆镜、剪辑、裁切、截帧、分离音视频和重开画布用大纲选中笔记。本机另下载同一未签名安装包，核对文件清单、SHA256、原图标、媒体组件、依赖许可、插件 CRC 和清单，以及 18 个助手文件。未在本机执行下载的安装器，保留运行中的 v0.3.1。未做真实账号登录、深度模型下载或付费生成。

[下载中心](https://qianxunjuhe.com/downloads) 已验证 Windows 两个链接均为 v0.3.6。安装包与源码均通过 HTTPS 全量 SHA256 和分段 206，目录清单 SHA256 为 `8a271946de2b0c25f2873dac4189d3a5cae49b4ad8b8c0cec6f09d01c5cb4ed7`。核对目录、引用、更新源和文件占用后，移除镜像站 v0.3.5 两个分发文件共 238,731,374 字节，保留 v0.3.6 两个文件 238,747,149 字节、v0.2.4 七个文件 1,017,406,739 字节。分发根目录全部文件合计 2,693,407,336 字节。旧版签名更新源、GitHub latest 及两种 Mac 预览包维持 v0.2.4。官网通用升级提示仍沿用旧版文案，MyGo 需安装到新空目录，不迁移数据。

### 双宿主同机对照

下载校验后解出相同的 v0.3.6 前端，执行 `python scripts/measure-desktop-navigation.py --ui <解包的 ui 目录> --runs 3 --reopen`。SSD 空工作区，单位为毫秒。每行依次是到达首页、后端、文档可交互、开始导航到首页挂载、首次点项目和后续切换。不同阶段可能重叠。以内容挂载为准，未计入整屏绘制。两边均通过点击命中检查。

```text
wails fresh 1 2033 655 170 1676 37 16 10 11
wails reopen 1 1420 364 107 1105 27 14 10 11
mygo fresh 1 1661 766 563 1325 32 12 9 10
mygo reopen 1 1354 439 188 999 29 13 11 10
mygo fresh 2 1651 797 534 1293 38 11 9 10
mygo reopen 2 1354 433 204 1021 35 13 10 9
wails fresh 2 1632 659 135 1255 29 11 10 10
wails reopen 2 1369 354 102 1044 30 11 10 12
wails fresh 3 1610 707 151 1297 30 15 9 8
wails reopen 3 1397 379 113 1100 27 12 10 9
mygo fresh 3 1630 751 455 1230 34 12 10 10
mygo reopen 3 1351 448 233 1014 31 14 12 11
wails fresh median_ms 1632 659 151 1297 30 10
wails reopen median_ms 1397 364 107 1100 27 11
mygo fresh median_ms 1651 766 534 1293 34 10
mygo reopen median_ms 1354 439 204 1014 31 11
```

## 2026-12-13 · v0.3.6 节点大纲与可见性验证

对应 QTV-CANVAS-003、004、007，独立实现节点大纲。常驻侧栏和窄屏抽屉共用搜索、类型与分组筛选、虚拟列表和多选逻辑。拖放只传本次手势的临时标识，接收时校验当前工程和节点。快捷搜索仍限制结果数量，大纲可查全部。批图和分组收起后，隐藏子项退出选择。出现保存冲突时提示用户选择，确认时重新核对远端候选。

前端类型检查、ESLint、10 个文件的 80 项测试和 11 项浏览器测试通过。浏览器用 120 个节点验证虚拟滚动、多选、拖入真实助手输入区和按钮引用。Windows 本地另用临时测试夹具和隔离目录运行桌面端，浅色、深色都验证了导入两张 PNG、折叠、搜索定位、拖入前后位置不变，以及重启后展开状态与引用草稿恢复。另用冲突夹具验证警告、取消、确认和恢复提交。未调用付费模型。常规桌面测试增加了重新打开画布后通过大纲定位笔记的断言。

在 Windows 的 web 目录执行 `bun run scripts/measure-canvas-visibility.ts`。1 万个节点含 1,000 个分组，一半折叠。三种方式得到相同的 5,500 个可见节点，顺序和边界一致。五次计时如下，单位为毫秒。

| 操作 | 五次耗时 | 中位数 |
| --- | --- | --- |
| 逐项查找分组并计算边界 | 383.58、338.89、340.63、349.92、350.28 | 349.92 |
| 建立索引、筛选并计算边界 | 6.19、3.64、3.69、2.65、3.71 | 3.69 |
| 复用同一不可变列表的可见节点再算边界 | 0.21、0.34、0.79、0.16、0.33 | 0.33 |
| 构建大纲并搜索 | 26.80、24.97、20.46、15.34、17.40 | 20.46 |

以上只测 Bun 中的数据处理，未计入绘制、媒体解码和磁盘读写。大工程帧率、低内存模式、外部改动按批撤销及 Mac 尚待验证。

### 2,000 节点桌面实测

另用一次性 Go 测试覆盖文件，在标准桌面夹具的原始笔记、视频和连线外，增加 1,998 个互不重叠的文本节点。分别在两个重开的 WebView2 窗口中打开大纲，搜索并按 Enter 往返定位第 1997、30、1859、58、1934 号文本节点。每次从输入事件开始计时，用 DOM 变动监听记录列表只剩精确匹配、画布出现选中标记、节点边界完全进入窗口三个时刻。第一次实验在节点刚选中时立即检查可见性，发现视角还在移动，遂改为分开验证三个条件。每个窗口初次只挂载 19 行。

```text
nodes=2000 rows=19 open_ms=78 filter_ms=131,6,11,5,5 locate_total_ms=192,74,76,83,74 visible_ms=329,247,241,248,301
nodes=2000 rows=19 open_ms=71 filter_ms=27,11,7,4,5 locate_total_ms=91,88,74,84,76 visible_ms=257,197,227,255,222
```

10 次定位的累计耗时中位数依次为 6.5、79.5、247.5 毫秒。[画布平移](../web/src/pages/canvas/use-canvas-viewport-transition.ts) 设定了 220 毫秒的过渡，移动过程中节点可能提前进入窗口。结果仅代表本机合成场景的窗口几何和选中状态，不包含真人输入或显示器呈现时间，不能代替视频工程帧率测试。

### 同一提交的其他矩阵证据

另在 Windows 运行以下两组检查。前端在 web 目录用 `bun test` 指定文件。Go 在 backend 目录用 `go test -count=1 -v` 指定包和用例。目录中的存量行为与新功能分别记录，这些用例没有使用线上账户。

- QTV-IMAGE-003、AUDIO-001、AUDIO-002、ASSET-002。前端 9 个文件共 42 项通过，Go 生成模块 11 项通过。覆盖蒙版预检和原始字节、音色时长、语音及音乐请求差异、流式中断、角色和分镜引用。没有验证真实重绘图、歌词成品和音轨时长。
- QTV-ASSET-002、WORKFLOW-001、WORKFLOW-003、PLUGIN-003。前端 7 个文件共 78 项通过，Go 业务层和工作流适配器各 13 项通过。覆盖角色候选去重、媒体节点和连线、阶段限制、输出登记、模拟服务恢复和取消、导演台模板、运镜、场景锁及插件未获授权时的拒绝行为。尚未验证跨集同步、成功配方封装、循环输入拒绝、整组关窗恢复或真实第三方渠道。

<details>
<summary>专项复测命令</summary>

```sh
# web
bun test test/audio-speech-events.test.ts test/audio-generation.test.ts test/project-character-voice-formats.test.ts test/character-voice-duration.test.ts test/canvas-character-reference.test.ts test/canvas-storyboard-references.test.ts test/workflow-shot-references.test.ts test/canvas-inline-mask-edit.test.ts test/model-capabilities.test.ts
bun test test/canvas-workflow-builder.test.ts test/director-templates.test.ts test/director-template-mode-wiring.test.ts test/workflow-shot-generation.test.ts test/workflow-shot-delete.test.ts test/director-scene-lock.test.ts test/director-camera-paths.test.ts
# backend
go test -count=1 -v ./internal/generation -run '^Test(ImageMask|MaskPolicy|SpeechAudioEvents|RunMusic|MusicSSEEndpoint|MusicPlugin|MusicChannelName|MusicSignedResult|MP3Multipart)'
go test -count=1 -v ./internal/app -run '^Test(RegisterTaskOutputFromTaskPersistsMediaAssetAndArtifactIdempotently|ShortDramaWorkflowV2UsesProductionOrder|CreateProjectCharacterCandidates|WorkflowCompletionRequiresStageGate|CreateShotRevisionInvalidatesExistingArtifacts|ReplaceProjectUnitShotsCreatesGeneratedAssetReferencesAtomically|UnlinkShotAssetDeletesReferenceAndInvalidatesProduction|DeleteProjectShotCleansRelationsAndCompactsPositions|UpdateChapterSourceInvalidatesAllUnitArtifacts|RegisterTaskOutputAcceptsLinkedCanvasAndCreatesShotArtifact|ChapterStoryboard)'
go test -count=1 -v ./internal/provider/workflow -run '^Test(PluginAuthorizationBlocksRun|ConnectedInputsAreNotOverridden|FieldUnmarshal|RunRunningHubEnforcesPluginGate|NilPluginsFailsBeforePaidCreate|RunningHubRenewal|RunningHubCancellation|RunningHubWrongTaskID|AcceptedReceiptFailurePreservesOriginalAndResumeDoesNotCreate|LocalWorkspaceRejectsMediaUpload)'
```
</details>

## 2026-12-13 · Windows v0.3.5 正式发布与验收

[GitHub 正式版](https://github.com/smkicat/qianxun-juhe/releases/tag/v0.3.5) 和源码归档对应 `437f4f52045e7cc5fe9758fd265a9de2b5430590`。[质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49027227266)、[浏览器检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49027227141)、[Windows 新装与验证](https://github.com/smkicat/qianxun-juhe/actions/runs/49027245790)、[预览包核对](https://github.com/smkicat/qianxun-juhe/actions/runs/49029163367) 和 [正式发布](https://github.com/smkicat/qianxun-juhe/actions/runs/49029380088) 已通过。见[发布与校验回执](../release/published-v0.3.5.json)。

Windows Server 2022 使用随包媒体组件运行真实剪辑、裁切、截帧、分离音视频与中途取消测试。原生 WebView2 窗口验证首次点击项目、浅深色、CPU 深度组件检测、MCP、拆镜、剪辑、裁切、PNG 解码、原件导出和重开画布截取尾帧。NSIS 空目录静默安装后验证 86 个协议包和 CLI 握手。安装器未签名。本机下载核验 SHA256、解包检查原图标、媒体组件、许可、86 个插件的 CRC 与清单及 18 个助手文件，未运行下载的安装器，未替换用户仍在运行的 v0.3.1。未使用真实账号或付费服务。

下载中心目录 `catalog.json` SHA256 为 `4353a0f0241c91a4561a3e423a47ad0347561ef1593a04a3ec31f8a17add4f6c`。主下载、GitHub 备用地址均指向 v0.3.5。安装包与源码的 HTTPS 全量哈希和范围请求 206 均通过。替换镜像中 v0.3.4 的两个文件（238,699,029 字节），保留 v0.3.5 两个文件（238,731,374 字节）与 v0.2.4 七个文件（1,017,406,739 字节），共两个版本。含独立组件的站点文件共 2,693,391,541 字节。旧版三份更新清单、GitHub latest 和 Mac 预览保持 v0.2.4。网站的通用手动升级说明仍属旧版，MyGo 请遵循版本说明，另选空目录，不迁移旧数据。

### 本机原生交互补测

下述两项使用临时 Go 覆盖层扩展 `backend/cmd/desktoplab` 测试夹具，仅在本机运行。每次在隔离的新工作区建立四个工程，再通过实际画布控件操作，随后关闭窗口并启动独立进程，复读已保存的工程。测试用临时数据和构建产物已随临时目录清理。

- QTV-MEDIA-002 使用 6 秒、1280×720、24 fps 的 testsrc2 视频与正弦音轨。选中视频截取 5999 毫秒尾帧，执行音视频分离、确认画面裁切，将剪辑起点拖到约 1.5 秒后确认。重开时验证两个原始节点和五个新增节点，五份输出均有素材 ID、各自的资源 ID 和来源关联，全部能读取前 64 字节（206）。日志 `PASS reopen verify_native_edits=5 readback=ok`。
- QTV-MEDIA-003 在同样的合成视频上从第 3 秒开始反色形成硬切，通过「视频处理 → 自动拆镜」输入「AI 生成」角标，生成两行各 3 秒的分镜表、两段独立视频和两张代表帧。实测 Ctrl+Z 后工程从 7 个节点恢复为 2 个，Ctrl+Shift+Z 恢复到 7 个。再次重开，核验行与节点 ID、来源、素材引用及四份输出分段读取。日志 `PASS reopen verify_shots=2 history=ok readback=ok`。
- 已覆盖 Windows 本地固定素材，尚未覆盖 Mac 和所有编解码、真实长片情况。矩阵继续保留局部状态。执行 `python scripts/check-feature-matrix.py` 核对 20 个模块、80 个 ID，51 项局部、5 项历史、15 项待核实、9 项缺口。

### 双宿主同机对照

使用已核验安装包的前端和本机 SSD 运行 `python scripts/measure-desktop-navigation.py --ui <已校验的 UI 目录> --runs 3 --reopen`。列依次为到达首页、后端、文档可交互、导航至首页、首次点击项目、三次后续点击，单位毫秒。阶段可重叠，菜单计时截止到项目库挂载，未统计最终绘制时间。

```text
wails fresh 1 2302 766 197 1971 34 18 10 9
wails reopen 1 1414 333 81 1081 33 16 10 11
mygo fresh 1 1711 784 569 1362 31 12 13 11
mygo reopen 1 1323 445 214 978 29 15 9 9
mygo fresh 2 1622 738 487 1277 31 11 10 10
mygo reopen 2 1314 387 154 971 27 14 11 11
wails fresh 2 1578 711 208 1267 34 17 11 10
wails reopen 2 1397 360 99 1074 34 14 15 11
wails fresh 3 1633 711 157 1299 30 18 11 11
wails reopen 3 1366 344 104 1042 37 12 10 10
mygo fresh 3 1592 739 393 1136 29 14 12 9
mygo reopen 3 1331 471 220 974 30 12 12 9
wails fresh median_ms 1633 711 197 1299 34 11
wails reopen median_ms 1397 344 99 1074 34 11
mygo fresh median_ms 1622 739 487 1277 31 11
mygo reopen median_ms 1323 445 214 974 29 11
```

## 2026-12-13 · QTV-MEDIA-002 画布原生视频处理

本轮实现 MyGo 已入库视频的剪辑、画面裁切、PNG 截帧和音视频分离，复用上一版的原片校验和资源域。界面仅传资源 ID 与编辑参数。后台限定容器和本地协议，先生成并校验所有输出，再保存独立资源，新增结果节点前复核原片、当前工程和用户范围。处理阶段可取消。未入库素材保留浏览器路径。

- Windows 在 backend 运行 `go test ./internal/editing ./internal/mediatools ./internal/handler -count=1 -p=1` 通过。并行首次回归中独立 Node 助手测试曾出现退出码 0xc0000409，单项和全包顺序复跑通过，未确认并行失败原因。
- `TestDesktopVideoShots` 使用三色 3 秒片和右缘白条，验证 999 与 1000 毫秒分界、2999 毫秒尾帧、裁切白条像素与尺寸、1200 至 1800 毫秒片段和音轨。核对无声 MP4 的 H.264 码流逐字节一致、WAV 音轨与原片保留。批量截帧写出第一张临时图片后中止，确认没有新增资源或遗留临时目录。Windows 另用临时覆盖层验证 90° 旋转片、变帧率片和伪装成 MP4 的播放列表。
- 在 web 运行 `bun run typecheck` 及 `bun test test/canvas-video-edits.browser.test.ts test/canvas-video-playback.test.ts test/canvas-video-crop-pipeline.test.ts test/canvas-ffmpeg-warmup.test.ts test/canvas-video-inline-trim-overlay.test.tsx test/canvas-media-performance.test.ts test/canvas-media-persist-scope.test.ts test/canvas-video-shots.browser.test.ts`，67 项通过。浏览器验证真实画布 hook 的操作参数、派生节点、取消、切换项目、更换原件、拒绝残缺结果、原片直读及兼容副本缺失回退，接口和资产确认使用测试替身。
- 本机隔离 MyGo 窗口通过创建、编辑、重开和无效工作区测试。重开后选中视频，点击「关键帧截取 → 截取尾帧」，通过本机接口复读持久化的图片节点，确认来源、素材绑定、独立资源 ID 与 5999 毫秒时间码。其他操作仍需逐项验证重开，未测试 Mac。

性能复测使用 `python scripts/measure-video-edits.py`。同机、同一段 6 秒 720p 30 fps 合成片，Chrome 中运行原画布 WebAssembly 流程，再调用本机 Go 编辑代码。两端使用 libx264、veryfast、CRF 20 和 AAC，ffprobe 另核验每份输出的画面尺寸、时长和音轨。浏览器每项首轮含 Worker 初始化，后续复用，Go 每次均重新探测、启动编码器并核对输出。未计入工程写入和界面刷新。这项对照不测 Wails 与 MyGo 宿主本身。

| 操作 | Chrome 中原流程，毫秒 | Go 原生，毫秒 | 中位数变化 |
| --- | --- | --- | --- |
| 1.5 至 4.5 秒剪辑 | 6099、5524、5453 | 780、797、743 | 5524 → 780 |
| 960×540 裁切 | 7676、7259、7196 | 846、839、838 | 7259 → 839 |

## 2026-12-13 · Windows v0.3.4 正式发布与验收

[正式版](https://github.com/smkicat/qianxun-juhe/releases/tag/v0.3.4) 对应 `1d287d1391412ed1f79f79a1512119b2a36cb57b`。[质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49022387230)、[浏览器检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49022387161)、[Windows 新装与测试](https://github.com/smkicat/qianxun-juhe/actions/runs/49022485341)、[预览包核对](https://github.com/smkicat/qianxun-juhe/actions/runs/49023740424) 和 [正式发布](https://github.com/smkicat/qianxun-juhe/actions/runs/49023971211) 已通过。[验收回执](../release/published-v0.3.4.json) 登记安装包、源码和校验值。

Windows Server 2022 使用打包的 FFmpeg 执行真实拆镜测试，安装到空目录后验证 86 个插件与 CLI 的 MCP 握手。原生窗口测试覆盖创建、编辑、重开、损坏的工作区、侧栏点击、深度组件检查、拆镜和视频读取。本机下载并核对 SHA256，解包检查原图标、媒体、许可、86 个插件的 CRC 与清单，以及 18 个助手宿主文件。没有运行下载的安装器、替换用户正在使用的 v0.3.1、测试真实账号授权、下载模型或付费调用。

下载中心与 GitHub 的 Windows 主、备下载均为 v0.3.4，实测安装包与源码 HTTPS 全量哈希、Range 206 和目录结构。下载中心移除 v0.3.3 两个分发文件（238,662,617 字节），保留 v0.3.4 两个文件（238,699,029 字节）与 v0.2.4 七个文件（1,017,406,739 字节），共两个版本。含独立组件的站点文件共 2,693,359,192 字节。三份旧签名更新清单、GitHub latest 和 Mac 预览均保留 v0.2.4。网站通用升级提示仍按旧版描述，MyGo 以专属说明为准，必须新装，旧工作区不会自动带入。

### 菜单与启动

使用解包校验后的 UI，在本机 SSD 上执行 `python scripts/measure-desktop-navigation.py --ui <已校验的 UI 目录> --runs 3 --reopen`，两种宿主交替运行。每行从左至右为到达首页、后端、文档可交互、导航至首页、首次项目点击、后续三次点击，单位毫秒。中位数行最后一项是后续点击的汇总中位数。阶段有重叠，不能相加。统计到项目库挂载，不包含最终绘制。

```text
wails fresh 1 2221 692 168 1879 36 25 11 9
wails reopen 1 1359 363 94 1013 26 15 31 11
mygo fresh 1 1978 802 527 1584 35 16 9 11
mygo reopen 1 1256 416 203 940 27 14 31 17
mygo fresh 2 1637 801 536 1261 32 12 10 10
mygo reopen 2 1346 466 288 1028 26 12 10 10
wails fresh 2 1644 716 172 1309 28 17 14 10
wails reopen 2 1391 337 86 1071 26 14 12 11
wails fresh 3 1679 707 180 1344 29 15 9 9
wails reopen 3 1388 350 105 1068 30 10 9 9
mygo fresh 3 1714 843 569 1319 31 14 12 10
mygo reopen 3 1337 453 236 1008 29 11 9 9
wails fresh median_ms 1679 707 172 1344 29 11
wails reopen median_ms 1388 350 94 1068 26 11
mygo fresh median_ms 1714 802 536 1319 32 11
mygo reopen median_ms 1337 453 236 1008 27 11
```

### 补充验证

- 用临时 Go 测试覆盖层运行实际拆镜代码，验证中文「AI 生成」角标、变帧率、取消和拒绝伪装成本地 MP4 的播放列表。使用 `-display_rotation:v:0 90` 写入并通过 ffprobe 复核旋转信息，640×360 视频转出 360×640。旧的 rotate 标志在这版 FFmpeg 未生成旋转元数据，未用作通过依据。
- 24 fps、320×180、30 分钟双色测试片在 1799 秒处识别切点，探测与分析约 2.90 秒，含生成共 10.09 秒。1080p、30 fps、9 秒有声 testsrc2 与色条拼接片在 6 秒处识别切点，探测与分析约 0.52 秒，含转码、角标、代表帧共 4.04 秒。不含素材入库和画布绘制，均为单次合成样本，不能据此估算真实长片速度。
- QTV-CANVAS-003/004/007 在 Windows 单独执行 `bun test test/<名称>.test.ts`，名称为 `canvas-node-search`、`canvas-spatial-index`、`canvas-layout-categories`、`canvas-media-performance`、`canvas-appearance`、`canvas-theme-isolation`、`canvas-external-document-merge`、`canvas-external-revision`、`canvas-external-revision-store`，共 75 项通过。空间索引另用 100×100 规则网格和一个大容器，在 10%、25%、50%、100%、200% 各取 6 个 1920×1080 视口，未限量结果与逐项几何求交的内容、顺序均一致。未测实际绘制帧率、加载媒体后的内存峰值和远景渲染上限。
- QTV-IMAGE-001/004 与 QTV-ASSET-004 执行 `bun test test/canvas-grid-split.test.ts test/canvas-image-annotation.test.ts test/canvas-generation-history-picker.test.ts test/canvas-generation-history-preview-resolve.test.ts test/local-external-asset-sources.test.ts`，21 项通过。Windows 执行 `go test ./internal/eagle -count=1` 时当前用户没有创建符号链接的系统权限。单独排除 `TestPathJailCanonicalizesLibrarySymlinkAndRejectsEscapingSymlinks` 后其余 16 项通过，Linux 全量后端检查通过。未修改系统权限或接入真实外部素材库。
- 初次 Windows 接口回归未关闭测试数据库，临时目录遗留 24 个测试文件（81,459,984 字节）。仅修复测试资源释放顺序，未手动删除数据库。复跑整个 handler 包通过。

本次补测后矩阵计数为 51 项局部、5 项历史、15 项待核实、9 项缺口，80 个 ID 完整。下方保留各阶段当时的记录。

## 2026-12-13 · QTV-MEDIA-003 自动拆镜

新增本地视频切点检测、手工增删与调整、独立片段与代表帧、分镜表和右上角文字。输出均为派生资源，画布整组插入与撤销。撤销、更改工程或取消不会删除原视频。已保存到素材库的资源不会随撤销删除。切点最多 63 个，单段最短 250 毫秒，支持 30 分钟以内的原片。检测对硬切更敏感，尚未验证全部转场、长视频、旋转元数据和变帧率素材。角标仅支持 Windows。

- Windows 使用随包 FFmpeg 执行 `go test ./internal/editing ./internal/mediatools` 和 `go test ./internal/handler -count=1`。3 秒有声合成片切点为 1000 和 2000 毫秒，改为 1200 和 2000 后核验三段音轨、代表帧、角标、原件字节、错误范围和跨工作区拒绝。测试进程现在跨平台模拟编码异常，接口测试释放工作区与数据库后再清理临时目录。
- 在 web 执行 `bun run lint`、`bun run typecheck`、`bun test test/canvas-video-shots.browser.test.ts`。浏览器用模拟接口和真实画布历史记录验证浅色、深色、删改切点、时间码和节点关联、撤销重做及取消，3 个用例通过。
- Windows 本机隔离原生测试使用新的临时工作区，成功创建、编辑和重开四个工程，校验首次点击项目、主题、视频跳转和 MCP。经 MyGo 的真实接口对 6 秒无声视频在 2400 毫秒处拆分，校验代表帧解码和子视频 206 分段读取。未将这三次不同场景的启动时间当作与 Wails 的同机基准。
- `python scripts/check-feature-matrix.py` 校验 20 模块、80 个 ID。45 项局部、5 项历史、21 项待核实、9 项缺口。

## 2026-12-13 · Windows v0.3.3 正式版

[正式版](https://github.com/smkicat/qianxun-juhe/releases/tag/v0.3.3) 标签对应 `243ee16dcf70e745116e4a296c0827bd3ed179d3`。[质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49018422007)、[浏览器检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49018422084)、[Windows 构建与安装](https://github.com/smkicat/qianxun-juhe/actions/runs/49018433149)、[预览校验](https://github.com/smkicat/qianxun-juhe/actions/runs/49019672573) 和 [正式发布](https://github.com/smkicat/qianxun-juhe/actions/runs/49019935182) 通过。预览和正式发布对应相同的安装包和源码。前面的候选构建未公开发布。校验值见[验收回执](../release/published-v0.3.3.json)。

Windows runner 的空目录安装检查验证了 86 个插件及安装后的 CLI 握手与工具发现。原生窗口测试在新建、编辑和重开时均通过实际 MCP 页面、命令行入口、CPU 深度组件检测和视频跳转。Windows 访问控制专项用例也通过。本机使用同提交源码和隔离目录验证原生 UI、CUDA 检测和 MCP 页面，用户安装的程序未替换。下载发布包验证 SHA256，解包后检查原图标、86 个插件 CRC 和清单、18 个助手宿主文件、媒体组件和 Go 依赖许可。未在本机执行下载的安装器、配置外部客户端、下载深度模型或使用付费服务。

### v0.3.3 同机双宿主抽测

执行 `python scripts/measure-desktop-navigation.py --ui <发布包解包目录>\ui --runs 3 --reopen`。在 SSD 各建 3 个空工作区、交替重开，使用相同的前端和插件。以下时间为毫秒。点击指标到项目库内容挂载为止，不含显示器实际绘制、输入延迟或大型项目加载。

| 宿主 | 首次至首页 | 重开至首页 | 重开后首次点项目 | 重开后重复点击中位数 |
| --- | --- | --- | --- | ---: |
| Wails | 2299、1655、1616 | 1449、1378、1425 | 33、31、27 | 10 |
| MyGo | 1659、1777、1711 | 1343、1339、1385 | 35、34、31 | 10 |

### 80 项核验

运行 `python scripts/check-feature-matrix.py`，20 个模块和 80 个 ID 全部对应。当前索引有 44 项局部证据、5 项历史记录、21 项待核实、10 项已知缺口。脚本核对文档一致性，不能替代验收。完整功能仍需按原始条件逐项验证，包括同系列更新、双架构 Mac、生产账号与模型、视频自动拆镜、跨项目多窗口及分发服务。

### 下载与保留记录

- Chrome 打开[官网下载中心](https://qianxunjuhe.com/downloads)，已显示 Windows v0.3.3 镜像和 GitHub 备用地址。网站实际目录校验选择 Windows 正式版 v0.3.3、Mac 双架构预览版 v0.2.4。为避免 Wails 自动升级到独立安装版，GitHub latest 和三份原更新源保持 v0.2.4。网站通用安装提示的七种语言修订仅在网站工作区验证，尚未部署，安装以新版说明为准。
- 镜像同时校验源码包（77,389,391 字节）和安装包（161,273,226 字节）的完整下载 SHA256 与 HTTP 206 分段内容。切换版本目录后移除 v0.3.2 的两个旧分发文件（234,960,583 字节）。现存 v0.2.4 和 v0.3.3 共 9 个版本文件，合计 1,256,069,356 字节。计入独立组件和清单后镜像共 2,693,322,818 字节。
- 本机验证使用临时目录，结束后未保留新的安装包或解包副本。已核对摘要并移除被替代的 v0.3.2 安装包（157,588,353 字节）。保留运行中 v0.3.1 的安装包和 v0.2.4 的 7 个原更新源文件，本机发布文件共 2 版、8 个文件、1,174,861,884 字节。用户应用、工程、设置均未替换。

## 2026-12-13 · 助手、外部工具与本地权限

QTV-AGENT-001、004 至 006，QTV-LOCAL-005、QTV-SKILL-001。验证使用临时 SQLite、临时工作区、合成素材及回环地址。全过程没有配置用户的外部客户端、读取真实工程或调用付费模型。

### MCP 实际连接

旧测试在可执行文件旁创建占位文件，MyGo 安装器实际没有附带 CLI。加入真实 CLI 后，原生窗口读取连接管理仍返回 403。原因是桌面来源检查仅列入了 Wails。现仅为经过启动令牌校验的本机请求增加 MyGo 在 Windows 实际使用的精确来源。管理凭据仍检查 UI 引导密钥，外部工具不能管理连接。

- [构建程序](../scripts/build-mygo-windows.py) 单独编译 `cli/qianxuntv.exe`，测试程序放在 cli 目录旁，打开「千寻聚合 MCP」核对连接状态及命令。NSIS 安装到空目录后，比对安装前后字节，并用 [随包验收脚本](../scripts/smoke-packaged-cli.py) 在隔离服务上走 MCP 初始化、工具发现和错误凭据拒绝。CLI 另收集 Go 依赖声明。
- 在本机以 Vite 生产构建与真实 CLI 运行独立 MyGo 测试程序。新建、修改和重开三个进程均通过侧栏、CLI 路径、MCP 页面、CUDA 组件状态、4 个工程及每阶段 20 次视频跳转。无效工作区按预期拒绝，匿名请求 403。未启动用户自己的工程或在其工作区签发连接。
- 在 backend 运行 `go test -count=1 -v ./cmd/beeftv ./internal/runtimeinfo`。集成用例编译 CLI 并启动隔离服务，实际创建和读回画布节点，重启后重复请求只保留一个节点。其子用例通过官方 MCP 客户端检查协议握手、工具说明、冲突、只读拒绝和断开。需要外部进程环境变量的单独测试入口跳过，同一用例在集成服务内执行通过。前端 `bun test test/agent-clients-settings.test.ts` 通过 19 项。

### 权限及限制

参照 [OWASP ASVS 5.0.0 第 13.3.2 项](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x22-V13-Configuration.md)、[认证](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)、[会话管理](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)、[密钥管理](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)、[请求来源检查](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) 和 [Windows 文件权限](https://learn.microsoft.com/en-us/windows/win32/fileio/file-security-and-access-rights)，本轮检查最小权限、凭据隔离和拒绝越权。

Windows 新建本地 owner、助手宿主和客户端登记文件时，先指定进程用户为所有者并设置禁止继承的 DACL，读取实际权限后才写入内容。登记表仅存令牌哈希，读取失败或空的 owner 文件不能触发悄悄重置。Unix 保留 0600。Windows 测试实际读取新文件及撤销后替换文件的所有者、访问项和继承标志。bootstrap 中覆盖可信界面签发、外部客户端拒绝、伪造来源、非本机请求、缺失凭据与撤销。路径包含中文和空格。未用第二个 Windows 登录账号、非 NTFS 介质或企业域策略验证，未迁移或修改已有凭据，未进行全面 ASVS 认证。应使用只有自己可写的工作区。

### 离线助手回归

- agent-host 使用已锁定的 Pi 1.2.0，Bun 1.4.5、Node 24.15.0。覆盖 skill-resource、operation-policy、operation-bridge-search、session-identity、host-runtime-probe、durable-request-budget、durable-skills、durable-session-owner、durable-model-switch、durable-turn-budget。最后一次合并运行 10 个文件，23 项通过。使用本地模拟模型与操作端点检查会话重启、补充输入、请求上限、意外退出、回执幂等、技能固定版本与模型切换。首次预算探针启动超时，独立重跑通过。模型切换用例原先直接传 URL pathname，在 Windows 进程没有加载探针，改用 fileURLToPath 后通过。
- 使用随包 FFmpeg，运行 `go test -count=1 ./internal/assistantruntime ./internal/assistantturns ./internal/agentops ./internal/operations` 对应分包测试，以及 app 画布搜索与回合权限用例。首次 operations 测试未把随包二进制加入 PATH，补齐后原生媒体用例全部执行通过，含画布资源归属、按源时间取样、JPEG 摘要、指定时段的 WAV、黑场、静音和边界。未验证所有剪辑工具。
- 在 Windows 上，首次运行的两个测试夹具未关闭临时 SQLite 文件，业务断言后清理失败。改为测试结束先关闭服务和连接再回收，复测通过。首次失败遗留 38 个仅含测试数据的临时数据库，共 140,083,200 字节，未手动清理数据库。没有修改数据库结构或引入数据迁移。

### 真实本地工作区与模拟模型

另外执行 `go test -count=1 -v ./internal/handler -run 'Test(DefaultDurableHostDispatchesActualNativeMediaBytes|SelectedSkillsActualHostBusinessFlows|DurableActualHostRestartsAgainstRealGoTurnAndUndo|FullAccessActualDurableCrossCanvasMoveCrashReplayAndGroupUndo)'`，4 项通过。为 Windows 夹具增加服务与数据库连接释放，未改业务行为。

- 真实 Node 宿主和 Go 本地工作区跨进程恢复后，结果共 3 个节点、2 条连线。撤销回到初始 1 个节点、0 条连线。另验证双画布修改在中断恢复后只有两份已完成回执，按回合整体撤销。
- 从临时资源提取图像、音频与视频片段，本地模拟模型服务核对来源版本和实际字节，未把视频结果冒充审片或模型推理。咖啡分镜、访谈区间和音频技能样例验证引用内容和新增草稿数量。未验收实际付费生成、完整成片、真实外部软件接入或长期休眠。

## 2026-12-13 · 随包协议插件与编辑面板

QTV-PLUGIN-001、002，QTV-DIAG-002。修改前每个空工作区都要写入 86 个随包插件，逐个创建临时文件、同步到磁盘并改名。现在启动时仍解析安装目录的包并查验协议，按 SHA256 复用当前运行时已校验的归档。归档内容合计最多保留 2 MiB，超出预算的包继续使用校验过的磁盘副本。用户安装包仍独立落盘。导出时复制返回并核对摘要，更新或损坏安装目录的文件不会改变当前运行中的版本。下次启动重新读取、拒绝无效包，不主动删除任何用户目录。

### 同一 MyGo 测试程序的对照

取 v0.3.2 发布包的 ui 和相邻 86 个协议包。测试脚本通过 Go overlay 让同一个可执行文件交替使用逐包写盘和内存复用，其他启动设置相同。每盘各 3 组新建与重开，逐组检查副本数分别为 86 和 0。以下为从宿主入口到首页及侧栏链接挂载的时间，单位毫秒，不含操作系统加载可执行文件、完整屏幕绘制或付费模型请求。

| 位置与操作 | 逐包写盘 | 复用随包内容 | 中位数变化 |
| --- | --- | --- | --- |
| SSD 首次 | 2918、2019、1963 | 1705、1869、1664 | 2019 → 1705 |
| SSD 重开 | 1870、1773、1666 | 1357、1418、1308 | 1773 → 1357 |
| 机械硬盘首次 | 19439、18267、18328 | 14360、12830、13586 | 18328 → 13586 |
| 机械硬盘重开 | 2145、1951、1970 | 2218、1766、2123 | 1970 → 2123 |

机械硬盘首次到首页缩短 4.74 秒，重开慢了 153 毫秒。样本少，磁盘缓存和系统负载会造成波动。每轮首页显示后等待 300 毫秒，再检查并点击目标坐标。两种方式均未出现侧栏首击被挡。单独测试 Go 服务时，用同一份 v0.3.1 资源在改动前后每盘各运行 4 轮。SSD 首次打开从 865.5 降到 554.5 毫秒，机械硬盘从 7533 降到 2999.5 毫秒。机械硬盘上的 app.NewLocal 从 4920 降到 216 毫秒。优化后首启默认内容仍花费 2029 毫秒，其中技能登记和技能包准备分别为 1065、942 毫秒，模板和工作流仅约 3 毫秒。分项独立取中位数，不能直接相加。

```powershell
python scripts/measure-desktop-navigation.py --ui <本地解包目录>\ui --compare-plugin-io --runs 3 --reopen
python scripts/measure-desktop-navigation.py --ui <本地解包目录>\ui --compare-plugin-io --runs 3 --reopen --scratch D:\qianxunTV\.local
```

### 功能回归

- 新测试先在原实现中复现额外写入。使用 SQLite 空库，核对禁用、替换随包版本、重新打开、用户安装包保留、损坏包拒绝导入、导出副本互不影响和超额大包校验。修复测试夹具的 SQLite 句柄释放。backend 下 `go test -count=1 ./internal/plugins ./internal/protocol ./internal/skills`、`go test -race -count=1 ./internal/plugins`、app 与 bootstrap 启动和插件定向测试及相关 go vet 通过。维持既有数据库结构和写入协议。
- 编辑器原先只在移除时通知，导致动态注册后不显示、替换时短暂空白。改为每个活跃面板订阅自己的快照，替换后再通知，旧卸载函数失效。成功重载清理该插件的过期画布类型，注册冲突保留原状态，内置节点受保护。渲染边界只处理 React 渲染故障，未覆盖插件进程故障或所有异步异常。
- 3 项前端回归先在旧逻辑下失败。修复后，编辑插槽、插件权限、节点、技能 API 等 10 个文件共 51 项通过。`bun test test/timeline-ui.browser.test.ts` 在 Chrome 通过 7 项，含浅深色下注册、缺权限拒绝、故障提示、替换和卸载。相邻面板未保存的输入在替换期间保留。改动文件 ESLint、类型检查通过。该用例使用本地测试插件，未接通在线市场。

## 2026-12-13 · Windows v0.3.2 正式版

[正式版](https://github.com/smkicat/qianxun-juhe/releases/tag/v0.3.2) 对应提交 `47fd5b1d074d7a2fff7b4d4f4c65272d6deae88f`。[质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49012097738)、[浏览器检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49012097731)、[Windows 构建](https://github.com/smkicat/qianxun-juhe/actions/runs/49012104570)、[预览校验](https://github.com/smkicat/qianxun-juhe/actions/runs/49013343671) 和 [正式发布](https://github.com/smkicat/qianxun-juhe/actions/runs/49013710431) 通过。GitHub 发布标志为正式版，原 Wails 客户端仍使用 v0.2.4。两个早期构建只生成草稿。最终构建通过了前一草稿中未通过的 Linux 字幕测试。

- [验收回执](../release/published-v0.3.2.json) 列明安装包、源码与 SHA256。Windows runner 运行源码原生测试，分进程检查新建、修改、重开和无效路径。4 个工程、明暗主题、侧栏、CPU 组件状态、每阶段 20 次视频跳播通过。随后用实际 NSIS 安装包静默安装到空目录，核对 86 个协议包及运行时。安装测试和原生窗口测试分开执行。
- 本机校验发布页安装包、SHA256SUMS 与 GitHub 返回值，使用 7-Zip 解包检查图标、86 个插件、FFmpeg、WASM、MyGo 与 x/image 的许可清单。自动审批拒绝本机组合安装与窗口自动操作，未在本机启动发布包主程序。保留运行中的 v0.3.1 和用户数据。未购买签名，未使用生产账号、真实对象存储或付费模型，未下载深度模型。未验收新版 macOS。
- SSD 上用解包后的 ui 及插件，执行 `python scripts/measure-desktop-navigation.py --ui <解包目录>\ui --runs 3 --reopen`。两种测试宿主均从空目录开始，交替运行。以点击位置命中侧栏链接并加载项目库内容为通过条件，未使用大型工程或系统级鼠标输入。

| 宿主 | 首次至首页，毫秒 | 重开至首页，毫秒 | 重开后第一次点项目，毫秒 | 重开后重复点击中位数，毫秒 |
| --- | --- | --- | --- | ---: |
| Wails | 2895、1878、1913 | 1635、1676、1661 | 37、29、29 | 12 |
| MyGo | 2073、2083、1961 | 1613、1744、1635 | 31、29、31 | 12 |

### 下载与保留记录

- [下载中心](https://qianxunjuhe.com/downloads) 经 Chrome 实测显示 v0.3.2 安装包主链接和 GitHub 备用链接。官网生产目录通过网站实际解析逻辑，Windows x64 选中 v0.3.2 正式版，macOS 两种架构选中 v0.2.4 预览版。通用安装提示的七种语言修订仍在网站工作区，未部署。安装请遵循版本说明，保留旧目录，使用空目录重新登录。
- 安装包 157,588,353 字节、对应源码 77,372,230 字节，镜像分别验证完整 HTTPS 下载的 SHA256 和 206 分段读取。切换目录后复核 v0.2.4 三份更新源和 GitHub latest 均未改变。静态镜像只保留 v0.3.2 和 v0.2.4 两版共 9 个文件，版本文件合计 1,252,367,322 字节，包含媒体组件和清单的镜像总计 2,689,620,735 字节。清理 v0.3.1 两个旧分发文件共 234,803,186 字节。
- 本机构建目录已核验 v0.3.2 安装包；自动审批策略拒绝删除 dist 中 v0.3.1 安装包（157,455,145 字节），两份安装包合计 315,043,498 字节。另有旧更新源 v0.2.4 的 7 个发布文件共 1,017,406,739 字节。三版合计 1,332,450,237 字节，本地产物保留数量仍超出两版要求。未改动已安装应用。一次启动测试失败留下 2,579,699 字节的临时浏览器缓存，自动审批拒绝删除。后续隔离测试正常退出。
- `python scripts/check-feature-matrix.py` 通过，20 个模块 80 个 ID 完全对应。单独构造漏行、重号、空列、名称不符、两表同时漏项五种临时样例均被拒绝。当前索引含 35 项局部证据、6 项历史记录、29 项待核实、10 项已知缺口。分类反映证据范围，没有将任一局部测试视为整项完成。

## 2026-12-13 · 参考快照与本地交互回归

在 Windows 使用 Bun 1.4.5，在 web 目录逐文件运行 `bun test --smol test/<名称>.test.ts --timeout 50000`，仅 diagnostics-native-export 后缀为 .tsx。浏览器用例使用本机 Chrome 和测试服务。以下 223 项为分组测试总数，同一功能可有多项测试，不能折算成已完成的功能 ID。

| 关联功能 | 测试文件名 | 观察到的行为及边界 |
| --- | --- | --- |
| QTV-CANVAS-008、QTV-GEN-002 至 004 | canvas-media-download、canvas-image-source、canvas-image-regeneration、canvas-video-regeneration、canvas-image-batch-retry、canvas-video-frame、image-resolution-tiers | 65 项通过。核对下载命名、显式参考连线、视频再生成约束、取帧时机和批次失败重试。没有验证所有输出文件的原图字节、原尺寸恢复或原节点重出 |
| QTV-CATALOG-002、QTV-GEN-003 | model-capabilities、seedance-task-constraints、video-settings-constraints、video-reference-duration | 51 项通过。核对切换模型时的模式约束、比例和时长，未验证服务器下发独立尾帧模式 |
| QTV-TASK-001 至 003、QTV-CATALOG-003 | canvas-image-recovery.browser、video-recovery.browser、external-video-settings.browser | 9 项通过。原任务取回、防止重复请求、画布持久化、深浅色窄窗提示及外部协议选择均用本地响应，未发生计费生成 |
| QTV-SHELL-004、QTV-CANVAS-001 | workspace-sidebar-state、workspace-sidebar-storage、canvas-theme-isolation、create-sidebar-theme、canvas-keyboard、canvas-keyboard-delete、canvas-keyboard-backspace-navigation、canvas-shortcuts、canvas-selection | 35 项通过。覆盖侧栏折叠记忆、存储受阻仍可操作、主题独立、文本选择与节点快捷键冲突。未测全部输入法或触控板 |
| QTV-CANVAS-005 至 006、QTV-LOCAL-003 | canvas-folder、canvas-folder-storage、canvas-batch-table、canvas-batch-connection、local-canvas-import-copy、local-canvas-export-contract | 53 项通过。核对文件夹存储、批量列重排与手工行保留、媒体与画板导入导出合同。未做跨设备工程复制 |
| QTV-DIAG-001 | local-storage-diagnostics、environment-check、diagnostics-native-export | 10 项通过。核对磁盘不足不展示私有路径、存储超时、诊断文件保存与取消，尚未全面审核真实诊断包 |

## 2026-12-13 · Windows 离线时间线

QTV-TIMELINE-001 至 004。使用随包 FFmpeg 8.0.1-qianxun-source-build 和 ffprobe。修复前，六秒混音与图片加空隙用例均因缺少 subtitles 滤镜而失败。`b83759d9` 在 Windows 检测到缺少滤镜时，使用本机字体绘制透明 PNG，并按字幕开始和结束时间合成。字幕文本不进入文件名或滤镜表达式。默认网页编辑器仍能使用 ffmpeg.wasm，网页的字体排版与原生路径独立。

- 把安装目录的 `media-runtime` 放在 PATH 首位，在 backend 运行 `go test -v -count=1 ./internal/editing ./internal/playback ./internal/mediatools -run 'Test(RendererRenderProbesActualOutput|RenderFFmpeg|BuildFFmpegArgs|RendererAccepts|OutputDuration|Playback|ClearCache|PrepareRebuilds|ExplicitFFmpeg|NestedFFmpeg)'`，19 项通过。检查视频顺序、末帧、空隙、原音、配音、背景音乐、淡入淡出和静音。960×540 取 0.2、1.0、1.8 秒样本，360×640 取 0.1、0.3、0.5、0.7、0.9 秒样本，确认字幕出现、重叠及消失。缺字时拒绝输出，取消时停止准备，关闭烧录无需字体。最初的 320×180 双字样例在 Linux libass 上只有 2 个亮白像素，未达到阈值。改用 960×540 和六字字幕，保留相同的亮度及像素数判断，Windows 复测通过。未逐字人工校对或验证复杂文字排版。
- 在 web 逐文件运行 `bun test --smol`，覆盖时间线、画布历史、保存、路由和项目库等 15 个文件，88 项通过。合并进同一进程时，跨文件模拟模块相互影响，3 组无法导入，单文件隔离后均通过。另跑 `bun test test/timeline-ui.browser.test.ts`，5 项通过。
- 真实 Worker 测试初次因临时 Vite 目录缺少固定版 ffmpeg-core.js 失败。测试装入同版本的 JS 和 WASM 后，设置 `BEEFTV_BROWSER_WORKER_TEST=1`，运行 `bun test test/timeline-worker.browser.test.ts --timeout 240000`，Chrome 下 8 项通过。检查编辑器和画布入口、MP4 音画字幕、取消与重试、损坏素材及编码失败。渲染计划使用固定样例，画布结果测到新节点回调，未调用线上服务。测试目录的修复独立于安装包。
- 仍待测试转场与变速、转写、歌词或字幕样式、响度均衡、FCPXML 导入、大项目和磁盘不足。原生导出与网页导出分开验收。

## 2026-12-13 · 无 WebView2 的工作区对照

在单独进程中只调用 MyGo 入口的 `openRuntime`，不初始化浏览器、不创建窗口或 WebView 配置。测试使用 Go overlay 在原有语句前后插入计时，正式程序不含计时代码。每盘 4 轮，每次创建独立的空工作区并重开一次。下表为毫秒中位数。分项没有覆盖每一步，分别计算中位数，不能相加还原总值。

| 盘与阶段 | 到本地服务可用 | SQLite 结构准备 | app.NewLocal | initializeService |
| --- | ---: | ---: | ---: | ---: |
| SSD 首次 | 832.5 | 116 | 505 | 177.5 |
| SSD 重开 | 687 | 6.5 | 611.5 | 20 |
| HDD 首次 | 7262 | 204.5 | 4818 | 1774.5 |
| HDD 重开 | 393 | 5 | 233.5 | 111 |

本机机械硬盘首启即使没有网页，也会在服务构造和内置资源准备阶段等待数秒。前者包括协议插件环境，后者包括模板、工作流与技能包。未进一步拆分每个插件。两轮测试分开运行，缓存状态可能不同。数据不含完整安装目录下的助手进程启动，不能当作正式程序从双击到显示首页的耗时。下一步应对这些读写分别计时，检查是否能合并重复操作，同时保持资源完整性检查。

```powershell
python scripts/measure-desktop-navigation.py --ui D:\QianxunJuhe-v0.3.1\ui --workspace-only --runs 4 --reopen
python scripts/measure-desktop-navigation.py --ui D:\QianxunJuhe-v0.3.1\ui --workspace-only --runs 4 --reopen --scratch D:\qianxunTV\.local
```

## 2026-12-13 · MyGo 并行启动

QTV-DIAG-002、QTV-LOCAL-005。先取得实例锁并校验工作区路径，随后同时初始化浏览器和本地服务。前端资源、桌面桥和媒体请求都等待本地服务就绪。启动失败使用 Windows 原生提示。退出时等待初始化结束并关闭已打开的本地服务。原生测试验证新建、编辑、重开、非法工作区四条路径，未授权请求返回 403。第一轮非法工作区测试退出后遇到 WebView2 临时文件清理失败。调整为已知启动失败时直接退出，复测四条路径均通过。

用 [基准脚本](../scripts/measure-desktop-navigation.py) 分别在两块盘各跑 4 轮。对照使用相同的 v0.3.1 前端文件、相同的 MyGo 测试二进制，只有是否先等工作区就绪这一项不同。前两轮分别让顺序启动、并行启动先运行，再重复一次。首启与重开各计算 4 次中位数，单位毫秒。不同批次的机器负载和磁盘缓存可能不同，请在同一批内对比。

| 盘与阶段 | 顺序启动 4 次 | 并行启动 4 次 | 中位数变化 |
| --- | --- | --- | --- |
| SSD 首次创建 | 2364、2219、2160、2252 | 2009、1943、1990、1990 | 2235.5 → 1990 |
| SSD 重开 | 1919、1920、2030、1951 | 1689、1627、1686、1702 | 1935.5 → 1687.5 |
| HDD 首次创建 | 18461、16465、16548、18202 | 16635、20447、18936、18093 | 17375 → 18514.5 |
| HDD 重开 | 2707、2061、2177、1983 | 1872、1847、1753、1854 | 2119 → 1850.5 |

磁盘首次初始化仍然较慢，尤其是机械硬盘。该测试包含数据文件和 WebView2 用户目录初始化，不能据此把全部时间归因于 React 或 WebView2。重复进入项目页的中位时间在 10.5–14 毫秒之间，未测大型项目或完整绘制耗时。

```powershell
python scripts/measure-desktop-navigation.py --ui D:\QianxunJuhe-v0.3.1\ui --compare-startup --runs 4 --reopen
python scripts/measure-desktop-navigation.py --ui D:\QianxunJuhe-v0.3.1\ui --compare-startup --runs 4 --reopen --scratch D:\qianxunTV\.local
```

## 2026-12-13 · 参考素材原件读取与重复上传

QTV-CANVAS-002、QTV-LOCAL-001。桌面桥只接收资源 ID。MyGo、Wails 与任务准备通过 Go 读取已验证归属的本地原件，不再完整复制文件到临时目录。自选对象存储按工作区、用户、目标、凭据摘要和内容合并并发上传。最近 5 分钟最多保留 128 条成功记录，复用时重新匿名读回验证，404 时重新上传。Seedance 只在单次请求内复用核对过的回执，每个位置仍执行尺寸、格式和限制检查。429 仅对文件 PUT 和存储检查 GET 最多重试两次，遵守 Retry-After，超过 30 秒停止并提示手动重试。不重发模型请求。

原有测试先复现相同素材上传两次和 HTTP 429 被误报为配置错误。以本机模拟存储测试上传、读取、内容变化、缓存失效、异主拒绝、授权变化、并发等待、取消接替和限流。运行 `go test -race ./internal/referencestorage`，以及 outbound、generation 全包与 bootstrap、app、cmd/desktop 定向测试。Go vet 和桌面独立模块检查通过。网页端 `bun test test/reference-preparation-retry.test.tsx test/generation-error.test.ts test/reference-media-upload.test.ts test/beefapi-omni-reference.test.ts` 通过 93 项，类型检查、lint 通过。另修复 Windows 助手回合测试未关闭本地测试数据库导致的临时目录占用。未连接真实对象存储或付费模型，未改用户数据。此批晚于 v0.3.1，发布状态单独记录。

## 2026-12-13 · Windows v0.3.1 首页首击与性能

源码 `a9050aa45d6a9d4b3ea38e56a703613cfbd3e488`。[质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49004780669)、[浏览器检查](https://github.com/smkicat/qianxun-juhe/actions/runs/49004780671)、[Windows 构建](https://github.com/smkicat/qianxun-juhe/actions/runs/49004786809)、[预览校验](https://github.com/smkicat/qianxun-juhe/actions/runs/49006051247) 和 [正式发布](https://github.com/smkicat/qianxun-juhe/actions/runs/49006621563) 通过。[原包回执](../release/published-v0.3.1.json)。

QTV-SHELL-002、004。在两种宿主上用 v0.3.0 前端分别启动 4 个空工作区，项目按钮中心共 8 次命中新手引导弹窗外层。旧测试的直接 hash 切换绕开了鼠标命中。原生测试改成点选侧栏中心、返回首页再点项目，旧包复现 `FAIL create stage=pointer-canvas`。引导改为手动打开，首页挂载后预加载项目库。测试中给路由增加独立 Suspense 键曾造成约 300 毫秒等待，正式包已撤销该改动。旧候选 `ad098f98` 未公开发布。

GitHub 安装包在新的空目录运行。Windows 原生窗口向菜单中心发送鼠标按下、抬起消息，首次从首页进入项目、返回再点、深色折叠侧栏再点均一次成功。核对“全部项目”“搜索项目”、选中背景和安装版本。深度捕捉显示 NVIDIA、尚未安装和下载入口。手动新手引导入口在隔离 WebView2 回归中可打开并关闭。没有在用户工作区生成测试项目。

官网 Windows 主备下载已切到 v0.3.1，Mac 两个架构保留 v0.2.4 预览。主节点对 EXE 与源码逐文件比对 SHA256 并检查 206 响应，Chrome 核对版本、更新日志与下载链接。官网页面的通用安装提示仍为旧版说明，七种语言修订在独立网站工作区验证，未随桌面包部署。MyGo 必须安装到空目录。下载节点已移除 v0.3.0 的两个镜像文件，释放 234,794,330 字节，保留 v0.2.4 与 v0.3.1 共两版，含公共组件 2,689,463,319 字节。GitHub 仍保留历史版本。发布工作区移除旧 v0.3.0 安装包，释放 157,455,735 字节，保留 v0.2.4 和 v0.3.1 共 8 个发行文件、1,174,861,884 字节，未触及旧安装的用户数据。

### Wails 与 MyGo 同机对照

两个 Windows 宿主都使用 WebView2，分别固定 Wails v2.16.0 和 MyGo v1.0.0-beta.11。用同一份 v0.3.1 Vite 产物、协议包、1280 × 800 隐藏窗口交替启动。每种组合新建 3 个空工作区，各自关闭再重开一次。临时程序、SQLite 和浏览器配置放在被测盘。首击前留 300 毫秒给新手引导等首屏逻辑，等待不计入首击。重复切换每轮 3 次，表内为毫秒中位数。

| 工作区 | 宿主 | 阶段 | 入口到首页 | Go 打开工作区 | 导航到文档可交互 | 导航到首页挂载 | 首页首次点项目 | 再进项目 |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| SSD | Wails | 新建 | 1863 | 924 | 132 | 1514 | 31 | 10 |
| SSD | Wails | 重开 | 1655 | 769 | 118 | 1356 | 26 | 12 |
| SSD | MyGo | 新建 | 2112 | 816 | 194 | 960 | 29 | 11 |
| SSD | MyGo | 重开 | 1883 | 613 | 130 | 984 | 27 | 11 |
| HDD | Wails | 新建 | 19783 | 18479 | 8951 | 19149 | 32 | 13 |
| HDD | Wails | 重开 | 2088 | 828 | 125 | 1715 | 29 | 14 |
| HDD | MyGo | 新建 | 19898 | 8850 | 7549 | 10059 | 33 | 13 |
| HDD | MyGo | 重开 | 2769 | 472 | 189 | 1790 | 32 | 14 |

以 Go 测试入口至首页报告为总时间。Wails 的启动回调与 WebView 可重叠，MyGo 当前先打开工作区再创建窗口。文档可交互时间包含在导航到首页的时间内，两列都含资源读取，不能相加或单独解释成浏览器引擎耗时。切页记录点击到项目页 DOM 挂载，未测合成帧、拖动帧率、大项目或模型吞吐。数据不能外推到所有设备。单独预跑的每组 4 次、未分阶段测试中，SSD 首次点项目 Wails/MyGo 为 29/31 毫秒，HDD 为 28/32 毫秒。以表中同轮分段结果为准。

运行以下命令时使用自己构建、信任的安装目录。脚本在临时目录通过 Go overlay 注入计时入口，退出后清理自己的测试目录。省略 `--scratch` 时使用系统临时盘，显式指定时只使用其新建子目录。

```powershell
python scripts/measure-desktop-navigation.py --ui D:\QianxunJuhe-v0.3.1\ui --runs 3 --reopen
python scripts/measure-desktop-navigation.py --ui D:\QianxunJuhe-v0.3.1\ui --runs 3 --reopen --scratch D:\qianxunTV\.local
```

## 2026-12-13 · Windows v0.3.0 正式版

[GitHub 发布页](https://github.com/smkicat/qianxun-juhe/releases/tag/v0.3.0) · [原包验收回执](../release/published-v0.3.0.json) · [公开预览](https://github.com/smkicat/qianxun-juhe/actions/runs/49000898644) · [正式发布](https://github.com/smkicat/qianxun-juhe/actions/runs/49001413969)

云端三次 WebView2 进程均得到 `depth=cpu nav=ok`。首次预览校验发现 Windows 的 sha256sum 使用星号标识二进制文件，修正读取格式后逐行核对文件名、哈希、数量和源码提交，未修改产物。下载 GitHub 原包并与摘要、校验清单双重比对，在空目录安装，退出码 0。核对主程序、原 ICO、86 个协议包、音频协议、媒体与 Node 运行时、MyGo 依赖声明。实际窗口验证侧栏、模型配置、账号入口、存储、深浅两色和折叠展开。点击“重新检查”后显示 NVIDIA 加速、尚未安装、约 3.5 GB 下载及 14.4 GB 空间需求。重复启动后第二个进程退出，原窗口保留。本轮未迁移旧数据。GitHub 正式版与已验收预览版使用相同字节。

Chrome 通过 Playwright 运行 `bun test test/login-progress.browser.test.ts`，12 项断言通过。使用本机模拟服务，验证登录请求延迟时不可重复点击，等待期间能显示链接，取消、授权过期、拒绝和确认后隐藏链接，重试后可显示账户操作。未使用真实账号。与 `channel-settings-pane.test.tsx`、`beefapi-connection.test.ts` 合跑，11 个测试共 86 项断言通过。

[官网下载中心](https://qianxunjuhe.com/downloads) 已用 Chrome 核对，Windows v0.3.0 主下载与 GitHub 备用地址指向相同安装包，两个 Mac 选项仍为 v0.2.4 预览。下载节点分别验证 EXE 与源码的 HTTPS 全文件 SHA256 和分段请求 206。GitHub latest 与旧客户端三个签名源仍指向 v0.2.4，避免旧客户端收到跨架构安装包。核对版本、使用状态与逐文件哈希后，从下载节点移除 v0.2.2 和 v0.2.3 共 14 个旧发行文件，释放 2,034,923,780 字节。保留 v0.2.4、v0.3.0 两版，软件目录含公共组件共 2,689,454,746 字节。

源码提交 `4135a723bf69cd8ce3bb7ac7352aa28f1808469d`。[GitHub 原生构建](https://github.com/smkicat/qianxun-juhe/actions/runs/48997522456)、[质量检查](https://github.com/smkicat/qianxun-juhe/actions/runs/48997514883)、[浏览器测试](https://github.com/smkicat/qianxun-juhe/actions/runs/48997514864) 均通过。正式 EXE 为 157,455,735 字节，SHA-256 为 `5dd07b881672862067ee5c7f338ca62024e12dee1b58088a85154606653d2627`。本机候选包已替换成此文件。

本地发布文件核对后，清理旧实验安装包、v0.1.0 至 v0.2.3 的旧包与 v0.2.4 重复构建共 35 个文件，释放 8,773,750,158 字节。保留 v0.2.4 正式回退文件和 v0.3.0 新安装包，共 8 个文件、1,174,862,474 字节。用户安装目录和数据未清理。

本机验收包括 `python scripts/build-mygo-windows.py` 新装核对 86 个协议包、Node 和原生媒体运行时，原生窗口三次独立启动均返回 `depth=cuda nav=ok`，确认出现“尚未安装”“下载组件”和可用空间。未点击下载。Go 的 beefapi、depthcapture、depthruntime、referencestorage、generation 五个包通过，网页端 7 个定向文件 33 项通过，类型检查与 ESLint 通过。

- QTV-ACCOUNT-001、004。设置、顶部账户和画布统一显示打开登录页、等待浏览器确认与完成登录。进度从现有连接状态读取，浏览器确认后隐藏临时链接。复用既有复制、取消、查询和状态处理。新增 2 个断言场景先复现进度不可见，改后登录相关 10 项通过。认证协议、凭据签发和后端授权条件未改。参考 [OWASP ASVS 5.0.0](https://owasp.org/www-project-application-security-verification-standard/)、[认证](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)、[会话](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)、[OAuth](https://cheatsheetseries.owasp.org/cheatsheets/OAuth2_Cheat_Sheet.html) 和 [CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)。尚未做新版本的生产账号授权及完整 ASVS 验收。
- QTV-SHELL-002、004。原生 WebView2 路由回归首先在资产导航失败。现已使侧栏和设置页从同一分区推导选中状态，切换分区时重置卷动位置，移除会盖住高亮的跨行浮层，浅深主题和折叠侧栏测试均通过。
- QTV-LOCAL-004、MEDIA-006。恢复实际占用、可用空间与组件安装入口，原生测试能从存储设置读取签名组件信息。新工作区不自动下载组件。新包接入按需下载、暂停、参考存储设置及按资源 ID 上传。未对真实云存储执行写入或下载大型模型。
- QTV-AUDIO-002。合入 [来源记录](SOURCE_PROVENANCE.md) 所列历史 MIT 音频改动。前端 9 项及后端 6 个主测试通过，覆盖 MP3 参数、完成事件、错误体、断流、签名地址和自选渠道，不推断本站已有可用模型。
- QTV-RELEASE-001、002、003。新增 [Windows 工作流](../.github/workflows/mygo-windows.yml) 和 [构建脚本](../scripts/build-mygo-windows.py)。不依赖旧版程序目录。核对签名组件清单，按锁文件打包 Agent、Node、内置协议、媒体工具和许可证。安装器要求新目录，先在临时目录解包核对插件和运行时。保留 [矩阵](FEATURE_MATRIX.md) 中未验证的其他平台与功能。

## 2026-12-12 · MyGo Windows 新安装实验版

**本机交付**　安装位置为 `D:\QianxunJuheMyGo\QianxunMyGo.exe`，工程和 WebView2 数据分别写入同级 `data\workspace`、`data\webview`。安装目录也包含用户数据，不能整目录删除程序。开始菜单快捷方式为“千寻聚合 MyGo 实验版”。本机已观察到首页、新建项目、项目、资产和切换到深色模式入口。关闭窗口后进程仍在且窗口隐藏，重复启动恢复同一进程和窗口句柄，活动实例为 1。

- 首次独立启动发现缺少 `plugin-packages`。开发测试可向上找到仓库资源，独立安装时没有这一路径。本机补装 86 个内置协议包后启动通过，逐包 SHA-256 与仓库一致。随即修复 NSIS，并在打包脚本加入临时新目录静默安装与内容校验。实验包内含协议包、FFmpeg、ffprobe、前端和许可文件。旧版程序与生产分发未改动。
- 最终安装包 `dist/QianxunJuhe-MyGo-Windows-Preview.exe`，93,862,358 字节，SHA-256 `33ad11661f8c12af6d900b82338c9205c828be32840f0d729b9eeac9dcf0593e`。保留一个实验包，已替换缺少插件的候选包。安装后程序占 206,872,343 字节，不计用户数据。独立目录静默安装及 86 包内容检查通过。安装目录必须是新目录，不提供升级或自动清理用户文件。
- 本机主程序的 9 个图标帧全部匹配 `assets/brand/qianxun-juhe/qianxun-juhe.ico`，托盘 PNG 匹配同套品牌文件。复用原 React 界面和主题，未改动 `web/src`。新增 3 个相关前端测试文件的复测共 14 项通过，覆盖画布独立主题、侧栏样式与账号设置。最终打包前跑过空工作区原生流程和导航边界测试，`go vet ./...`、`go mod tidy -diff` 与 `git diff --check` 通过。
- 早期对照测试出现 WebView2 文件锁延迟释放，三个临时目录清理未完全成功。自动审批拦截二次删除，检查时仅余 WebView2 临时文件共 6 字节及空目录。后续测试加入文件锁释放检查。打包临时目录均已清理。

**范围**　依据用户最新决定，新安装从空库开始。独立 Go 模块 [desktoplab](../backend/cmd/desktoplab/main_windows.go) 使用 MyGo v1.0.0-beta.11，只加载本次安装的界面和数据。已删除试验中的跨框架兼容路径。旧程序、工作区、缓存、登录与更新源保持原样。完整范围仍按 [80 项执行索引](MYGO_MIGRATION_PLAN.md) 跟踪。

**环境**　源代码基线为 `ee0f90bf`，本批变更在本地工作区。Windows 11 10.0.26200 amd64，WebView2 158.0.4370.61，i5-9400F，GTX 1660 SUPER，Go 1.27.3、CGO、Bun 1.4.5。正式版与实验版的 `go list -deps` 分别未引入对方框架。未更改主模块、数据库结构或网站。

| 对应矩阵 | Windows 新安装实测 | 未决项 |
| --- | --- | --- |
| LOCAL-001、002、005，CANVAS-001、005 | 新库为空，随后通过本机 API 建四个测试工程。重开真实 React 编辑器可定位文本、视频节点，核对连线和时间线引用。编辑后再次重启保留新标题。过时修订写入返回 409，无令牌请求返回 403 | 真实拖放、异常断电恢复和完整权限回归未覆盖 |
| SHELL-004 | 复用原工作台、侧栏、画布与主题。初始浅色，点击原按钮切深色，重启后保留，再切浅色。项目与资产搜索框实测浅色背景 RGB(241,241,243)、深色 RGB(32,32,32)，文字对比方向正确。画布维持独立深色默认值，MyGo 原生主题与 React 状态一致 | 未做所有页面逐像素比对 |
| MEDIA-007、ASSET-001、TIMELINE-001、003 | 生成 7,296,047 字节 1280×720 H.264 测试视频，表单上传、素材登记、206 部分读取、每次启动 20 次来回跳转与实际播放至末尾通过。导出原文件逐字节一致，中文 SRT 与取消保存通过 | 保存对话框由测试注入路径，未验收完整剪辑、字幕生成或多轨成片 |
| DIAG-002、LOCAL-004 | 测试三次进程启动，覆盖中文路径、可用空间、受控退出。WebView2 退出时等待释放测试配置锁。对照流量只含测试消息。自定义协议会合并事件，回环 HTTP 分段可读，业务 API 继续用受保护回环服务 | 不据此声称性能提升或真实上游 SSE 已验证 |
| RELEASE-001、002、003 | 原 ICO 和 32 像素 PNG 与品牌归档逐字节一致。单独生成本地实验包，不写生产更新清单 | 未做系统签名、公开发布或 macOS 验收 |

**复测**　从仓库根运行 `python scripts/build-mygo-windows.py`，要求现有项目工具链、媒体运行时和本地依赖声明目录。脚本构建独立 Vite 资源，在该资源上运行 [原生测试](../backend/cmd/desktoplab/desktop_windows_test.go)，通过后才打包。也可在 `backend/cmd/desktoplab` 设置 `CGO_ENABLED=1`、`QIANXUN_NATIVE_LAB=1`，运行 `go test -v -count=1 .` 和 `go vet ./...`。前端用 `QIANXUN_LAB_UI` 指定，默认 `web/dist`。此前合并 Bun 测试进程内存过高，停止后对计划列出的八个文件分别运行 `bun test --smol test/<文件>.test.ts`，75 项通过。`bun run typecheck` 与 `backend` 下的 `go test ./cmd/desktop -count=1` 通过。

**仍在进行**　现有启动配置、空间统计、媒体保存、文件保存四个接口已接通，另有原生主题同步。外链、可选目录操作、参考存储、深度组件与更新不按旧接口数量算完成。未验证新账号登录、线上模型、GPU 或真实付费任务。实验包不带 Agent 宿主及插件市场，F1–F4 尚未完成。

## 2026-12-09

### 已完成

- 在 `D:\qianxunTV` 从 `2327ee2d80282b10dd8bef0f26b48990d46f5c3b` 初始化客户端仓库；版本 `v1.7.26`。
- 设置仓库本地Git身份为 `qianxun <dev@qianxunjuhe.com>`。
- 保存完整实施方案，锁定功能对照 `63c288a8a76db32f4c98eb3ce1b7957df62d1094`。
- 客户端分支已改为 `main`；HEAD仍为指定基座，尚未新增提交或公开推送。
- 保存80项稳定功能ID的矩阵，区分历史基础、后续新增、服务缺口与实际验收。

### P1首批已实现

- `QTV-RELEASE-001`（部分）：新增共享产品身份，窗口和默认外观改为千寻TV，Wails产物改为 `QianxunTV`；安装器、更新包、CLI定位和Mac应用标识随之对应。
- `QTV-LOCAL-001/004`（部分）：独立默认数据目录 `QianxunTV`，CLI默认发现复用同一目录策略；选择根磁盘迁移时使用千寻目录，不自动采用原产品存储指针。
- `QTV-RELEASE-002/003`（部分）：更新构建必须提供千寻自己的HTTPS feed与公钥，使用 `QIANXUNTV_UPDATER_*`，不回退原官方feed/配置。发布输入同时拒绝新旧产品的Win/Mac用户数据目录。
- 按用户要求复用官网原Logo和favicon；JPG原图SHA256与官网文件匹配，浅色主题不反色，加载页不再用旧图形遮罩。原生PNG只增加方形白色留白，原图像素保持不变。自制SVG/PNG已移除。
- 原发布器和已发布版本升级夹具尚未迁移，正式发布工作流明确先停止，不能借此创建Release或向云存储写入。当前不宣称发布链路已具备可用性。

### 正在实施

- P1其余品牌入口、云连接切换和完整平台配置继续按矩阵推进。

### 尚未执行

- 千寻浏览器授权和网关客户端接口实现。
- 后续全功能融合及高级上游接通。
- 双端功能运行、签名、公证、公开发布和付费上游验收。
- 尚未生成可供正式使用的千寻TV安装包；不能把当前仍需迁移原云连接的开发工作树当作已接通千寻账号的客户端。

### 验证证据

- 仓库初始化时观察到HEAD精确匹配指定SHA、版本为v1.7.26、工作树干净、仓库本地用户名和邮箱正确。
- Windows / Go `go1.27.3 windows/amd64`：在 `backend/` 运行 `GOFLAGS=-mod=readonly go test ./internal/desktopupdate ./cmd/update-release ./internal/desktopstorage ./internal/runtimeinfo`，四包通过。包含更新验签/布局/替换、显式feed配置、用户目录拒打包、新旧工作区隔离和CLI发现回归。
- 初次Windows外观测试因环境为 `CGO_ENABLED=0` 无法使用go-sqlite3而失败。改用WSL Ubuntu / Go `go1.26.8 linux/amd64`、`CGO_ENABLED=1` 后，`go test -p 2 ./internal/appearance` 通过；`go test -p 2 ./internal/app -run '^TestAppearance(DefaultsPreserveBuiltInBrand|BackfillsVersionSevenFieldsForExistingSetting)$' -count=1` 通过。此证据不替代Windows/macOS运行验收。
- 同一WSL CGO环境：`go test -p 2 ./internal/handler -run '^TestTrustedDesktopUICanCommitDocument$' -count=1` 通过，验证受信任桌面本地提交及拒绝未授信调用的现有边界。
- 前端使用Bun `1.3.14`，`bun install --frozen-lockfile --ignore-scripts` 成功，依赖锁和Go模块文件未改动；`bun run typecheck` 通过，`bun run build:slim` 通过。最终构建在官网Logo调整后重新执行并通过，属于前端构建，未替代原生桌面打包。构建仍报告既有大chunk提示。
- `python -m unittest scripts/test_smoke_desktop_installer.py -v`：5项中4项通过、1项Mac专用测试跳过；该结果不证明实际NSIS安装/卸载和Mac DMG验收已完成。
- PowerShell发布脚本语法、Wails JSON、工作流YAML、NSIS UTF-8 BOM和 `git diff --check` 检查通过。矩阵80个ID无重复；最终前端产物中的官网Logo/favicon与源文件相同，自制标识不存在。
- `D:\tapi` 未在本批修改；没有执行生产发布、真实模型生成、付费调用或服务器迁移。

### 下一批工作

按主方案P1/P2继续完成所有用户可见旧入口和云连接切换，定义千寻浏览器授权合同与统一能力目录。授权实现必须完成安全回归，涉及网关数据库行为时执行真实三数据库矩阵，再进入各模态生成与完整智能创作闭环。

## Windows 本机安装与千寻账号接入批次

本节更新前一批记录中的“尚未执行”状态；前述未修改网关、未生成安装包等结论仅适用于前一批。

- 已生成并真实安装 v0.1.0 Windows 本机验收包，内置独立 Node 和 FFmpeg/FFprobe，原生软件已启动并完成本地视频播放、项目重启保留。
- 已实现并部署千寻官网浏览器授权页、设备授权接口和客户端连接接口；部署使用精确线上源包加本批增量，未把整个 `D:\tapi` 脏工作树部署到线上。长期登录版本 `taiyi.85690c495db7` 已替换早期24小时授权；真实浏览器授权、客户端退出重开保留、改密/撤销回归已完成。
- 客户端仅显示千寻聚合连接，官网入口与原 Logo 已替换，历史来源和必要许可证保留。
- 工作台默认浅色、深色切换、官网原 Logo、原生标题栏同步均已安装版验证；最终安装 v0.1.3-dev。授权安全回归在 SQLite 3.50.4、MySQL 5.7.44、PostgreSQL 9.6.24 真实实例通过。
- 一次真实 `seedance-2-0-fast` 视频生成成功，费用额度折合约 ￥1.87；已修复请求合同与成片嵌套字段解析，复用同任务取回并播放到结尾，原生保存 MP4 实际落盘。没有追加付费生成。
- 联调另发现既有网关全局媒体归档会保存客户端成片；已在 `taiyi.9ea044520c31` 发布本机媒体边界修正，三个真实数据库下验证通过，原有网页/API归档保留。没有新增付费任务，原测试任务和已有成片保持保留。
- 主方案中的回环 PKCE、系统凭据库及刷新轮换仍待后续实现，当前不宣称完整安全目标或全部功能完成。
- 逐项证据和剩余验收见 [Windows 本机验收记录](WINDOWS_ACCEPTANCE.md)。完整功能矩阵仍继续推进，不宣称全部最新版功能已融合。

## 账号、日志与第三方接入界面批次

- v0.1.4-dev已真实安装：修复日志透明背景、使用千寻自身0.1.x记录，并增加独立账号入口和「退出登录」按钮。浅色、深色和登录保留均已实机观察。
- 按用户新增决定，恢复历史基座第三方API接入。原有服务地址、Key、手动模型、协议和请求头能力保留；千寻继续作为默认内置服务。方案和矩阵中早期“仅本站算力”的限制已替换。
- 已核对上游最新正式版v2.9.1及查询时主分支04ec25c1，记录当前功能差异和未验收项；仅只读比较，开发基座未切换。
- 26项前端合同检查、配置加密恢复、精确来源密钥绑定回归通过；没有外部供应商真实生成，未保存检查草稿。
- 侧栏左下角整理和浅色新建项目按钮已合入，v0.1.6-dev 实装确认文字、图标和浅底细边框均可见。

## 千寻聚合品牌与本地素材

- v0.1.6-dev 已安装验证：窗口标题、菜单和桌面快捷方式显示「千寻聚合」，账号仍连接、本机三个项目保留，浅深主题 Logo 和独立日志正常。
- 官网原图保留，图标与中文原字形分离为透明 PNG，制作 16–256 九尺寸 ICO 和 16–1024 PNG，素材及 ZIP 保存在 `assets/brand/`。小尺寸系统图标仅使用桥梁无限符号，不带文字。
- 网站纯静态 favicon 已替换，兼容旧入口和新版本路径；线上两个入口 SHA-256 与本地一致。没有切换并发更新后的服务器程序版本，没有新增数据库快照。
- v0.1.7-dev 加入 Windows 托盘及明确的透明快捷方式图标，侧栏只留字标，开合改用 PanelLeft；完整安装包已安装成功，实际观察透明任务栏和托盘图标、托盘菜单，并验证隐藏后点击托盘恢复，重新安装后账号和项目仍保留。详见 Windows 验收记录。

