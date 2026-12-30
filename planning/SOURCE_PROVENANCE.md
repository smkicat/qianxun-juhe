# 千寻聚合源码与素材来源记录

主方案：[完整实施方案](../QIANXUNTV_PLAN.md)。本文件记录实际采用的来源，不以功能相似推定代码许可。

发布方案：[打包发布与下载中心](SIGNING_RELEASE_PLAN.md)。自有公开仓库为 `smkicat/qianxun-juhe`，开发继续在 main 上从下列固定历史基座演进。下文保留早期实施批次名称；当前产品名称为千寻聚合。

## 原生剪辑、素材工作流与个人说明

沿用历史基座已有的 Go 时间线渲染任务、素材归属检查、字幕编码、FFmpeg 滤镜、RunningHub 插件与字段配置页。千寻聚合补充 MyGo 原生工程包与字幕导出、成片资源回填、工作流授权检查和声明式 8K 选择。工程交换格式参考 [Apple FCPXML 1.7 DTD](https://developer.apple.com/library/archive/documentation/Miscellaneous/Conceptual/LegacyDTDsFinalCutPro/FCPXMLDTDv1.7/FCPXMLDTDv1.7.html)，按现有剪辑计划生成。未引入第三方工作流、模型权重或新版 BeefTV 受限实现。

## 多画布、批次与时间线编辑

本机复核沿用现有时间线轨道与片段、原生资源分段读取、兼容预览及撤销栈，补齐独立音轨播放、片段音量控制、轨道状态保存、分割字幕回填和多选删除。未引入新运行时、图标或外部样片。

画布剪辑弹窗直接复用原有 [editor-history.ts](../web/src/lib/timeline/editor-history.ts) 的 200 步撤销与重做。沿用现有轨道、片段和保存格式，补充同轨删除后前移、空隙收紧、轨道锁与手势合并。

2026-12-13 对照 [BeefTV 3ee7f64c](https://github.com/glanderness/BeefTV/commit/3ee7f64cccb70468cc284af811ab06b3d0ddcec6) 的功能清单。沿用千寻聚合现有项目分组、画布顶栏、批量生成调度器、助手起步提示和图片尺寸校验。新交互与任务确认保护在现有基座内实现，没有合并该快照的新增源码、图标或服务配置。

复用现有工作区的 NavGroup、项目卡片、项目状态更新和修订冲突检查。按本机画布与短剧项目归属汇总任务及候选资产，前端对同项目的子画布合并显示。沿用原数据表，未引入额外依赖。

## 助手联网查资料

复用历史基座的助手模型选择、Responses 流事件解析和自定义渠道中转。依据 [OpenAI Responses 网页检索协议](https://developers.openai.com/api/docs/guides/tools-web-search/) 处理完成事件和网页注释，独立实现用户确认、行内引用、复制和 MyGo 来源链接转交。没有增加第三方搜索账号或新的模型循环。

## 版本对比与人工选优

在历史 MIT 基座的 `CanvasVersionCompareModal` 内复用当前项目的 `useResourceVideoPlayback`、`CachedResourceImage` 和已有主版本标记、画布定位回调。补充按时间点对齐与按需载入。选优由用户决定，未引入第三方评审模型。

## 角色配音和多音轨提取

沿用历史 MIT 基座 `2327ee2d` 已有的音色名称、`/voice-profiles`、角色卡声音版本绑定、画布音频请求和试听缓存。把既有 MiniMax Speech 选项接入角色音色库，补充配音输入分离和模型检查。多音轨由本项目已有 Go 媒体工具和 FFmpeg 逐流提取，不引入新模型、素材或运行时。

## 任务中心、技能库、插件管理与剪辑入口

复用 BeefTV v1.7.26（MIT，`2327ee2d`）中已有的 `web/src/pages/tasks`、`skills`、`plugins` 页面及插件安装弹窗、时间线和 ZIP 工具。千寻聚合补齐路由、工作区导航、任务返回画布、本机技能副本与导出、受保护的媒体预览和插件确认操作。沿用项目图标与浅深色主题。未引入新版上游分发服务、账号或市场。

## Windows 多窗口和画布保存（QTV-SHELL-003）

使用现有 MyGo v1.0.0-beta.11 的窗口、调用方和关闭事件接口，以及已依赖的 golang.org/x/sys/windows 原生标题栏接口。复用项目卡片、画布保存和冲突保护流程，独立实现窗口归属、退出前保存、多窗口重复打开与删除保护。无新增第三方依赖、图标或受限上游代码。

v0.3.12 另核对 v0.2.4 的画布顶部菜单，沿用其「在新窗口打开」入口。新宿主调用自有窗口管理逻辑，不放开通用网页弹窗。重命名与复制使用本机既有画布保存协议。

## 本机视频选区（QTV-MEDIA-005）

以功能矩阵的区域处理要求为依据，复用仓库已有的画布裁切选框、已入库视频读写与取消流程，自行实现多选区操作、尺寸校验、全片固定区域处理及结果节点记录。使用随包 FFmpeg 的 drawbox、pixelize 和 delogo 滤镜。无新增依赖或图标，未引入后续受限上游源码、模型或云端接口。

## 短剧资产定稿和引用核对（QTV-ASSET-002、003）

v0.3.9 从本仓库既有的短剧工作台、素材不可变版本、项目关联、角色声音绑定和镜头引用出发，独立实现手动定稿、写入约束、旧版提醒与镜头定位。复用桌面界面信任校验、资产卡和产品弹窗。未复制目标快照的实现、素材或提示词，没有新增图标包。

## 随包媒体运行时（QTV-MEDIA-001、TIMELINE-003、004）

v0.3.8 复用本项目已有的 mediatools 路径解析和 Windows 隐藏控制台实现，修复时间线探测与转写准备仍依赖系统 PATH 的问题。沿用已核对的 FFmpeg、ffprobe 和第三方许可，无新增二进制依赖或外部代码。

## 首页创意与结构化分镜（QTV-SHELL-001、GEN-001、SKILL-003）

v0.3.7 根据矩阵目标独立编写五套商业及叙事模板、自由创意流程和四种风格。复用本项目的短剧节点和连线、画风快照、项目存储、画布助手引用及未发送草稿。分镜解析对照本仓库的章节 rows 和提示模板 shots 格式。未复制上游受限版本的代码、技能正文、界面素材或艺术风格示例，沿用原有图标和依赖。

## 画布节点大纲与可见性（QTV-CANVAS-003、004、007）

v0.3.6 根据矩阵交互要求独立实现，复用本仓库的快捷搜索词、节点注册表、分组和批图数据、助手节点引用格式、草稿存储与主题。常驻大纲沿用画布项目侧栏的虚拟列表方案，窄窗口复用 AppDrawer。版本冲突使用既有候选与确认流程。未引入受限版本源文件、字体、图标包或其他新增依赖。

## 原生画布编辑（QTV-MEDIA-002）

v0.3.5 沿用当前仓库的画布节点、裁切几何、素材归属与本机 FFmpeg 运行时。独立实现视频处理接口、原片保护、显示方向处理、音轨分离和按播放时间提取 PNG。性能对照直接运行既有浏览器处理代码与新 Go 实现，输入为 FFmpeg 合成视频。没有采用上游后续受限实现，也没有新增分发依赖。

## 自动拆镜与角标（QTV-MEDIA-003）

按功能矩阵中的行为要求独立实现。Go 侧在本机调用随包 FFmpeg，基于缩小的 RGB 画面和场景分数检测硬切。由 Windows 系统字体绘制角标，原片只读。画布沿用当前项目的资源、分镜行、节点连线、历史记录与主题组件。测试素材由 FFmpeg 生成，没有分发系统字体或引入后续受限版本的代码、图标与媒体。

## 固定代码来源

| 来源 | 用途 | 当前采用情况 |
| --- | --- | --- |
| `2327ee2d80282b10dd8bef0f26b48990d46f5c3b` / v1.7.26 | 唯一开发基座 | 已检出，在main上做本地修改；保留原MIT、NOTICE及第三方声明 |
| `4d58a22d8ea613127cbfe371ec6e8d57d40fea90` / v1.7.27 | 基座之后的 MIT 音乐交付修复 | 2026-12-13 按文件合入 QTV-AUDIO-002 |
| `63c288a8a76db32f4c98eb3ce1b7957df62d1094` / v2.9.1系列 | 完整功能目标与验收对照 | 仅用于需求盘点；本批没有从该快照复制生产实现，也没有整仓merge/rebase到该版本 |

## 2026-12-13 · 助手和 MCP

QTV-AGENT-001、004、006，QTV-LOCAL-005。从本仓库 `backend/cmd/beeftv` 和 Wails 的 CLI 打包布局恢复独立工具，在 `scripts/build-mygo-windows.py` 和 `backend/cmd/desktoplab/preview.nsi` 中增加构建、安装与验收。沿用 Go MCP SDK 和现有 `scripts/smoke-packaged-cli.py` 的隔离服务。新增 CLI 依赖声明目录 `agent-host/licenses/cli-go`。保留底层环境变量和模块标识，命令名及 MCP 服务名统一为 `qianxuntv`。

本仓库独立实现 Windows 新建凭据文件权限控制、MyGo 精确来源校验和测试。复用已声明的 `golang.org/x/sys/windows`。对应提交 `ec6443fb`、`109ca6e4`、`243ee16d`。未复制后续受限实现，未替用户接入外部工具。

## 2026-12-13 · 插件读取与剪辑面板

QTV-PLUGIN-001、002，QTV-DIAG-002。在本仓库已有 Go 协议包校验与 React 注册表上独立开发，提交 `f177c632`。随包插件归档按 SHA256 在当前进程复用，用户安装包仍走原来的持久化与完整性检查。前端沿用原插槽、权限表和节点定义，新增逐面板渲染错误隔离。原导演视口的恢复组件依赖 3D 渲染器与捕获释放逻辑，无法直接用于普通编辑面板。没有引入新依赖、图标、外部插件或上游受限代码。

## 2026-12-13 · Windows 原生时间线字幕

QTV-TIMELINE-002 至 004。用本仓库时间线语义计划和离线夹具复现随包 FFmpeg 不包含 subtitles 滤镜的问题。参考已有网页导出的按字幕绘字做法，在 [Windows 渲染入口](../backend/internal/editing/subtitle_windows.go) 独立实现按时间点合并图层，代码提交 `b83759d9`。本地读取系统字体，安装包未附带 Windows 字体。使用 BSD-3-Clause 的 golang.org/x/image，后端模块固定 v0.44.0，MyGo 独立模块解析为 v0.46.0。二进制依赖通知随安装包提供，原媒体组件和源码版本保持 v0.2.1-3。

## 2026-12-13 · 参考上传

QTV-CANVAS-002、QTV-LOCAL-001。按 [固定快照对比](LATEST_UPSTREAM_COMPARISON.md) 中 `89c3e77a297539ef2609ad0cdc86c81ba2291cd8` 的公开行为目标独立实现。沿用本仓库资源所有权校验、对象存储签名与上传回执协议，没有从该受限版本复制代码。实现位于 `backend/internal/referencestorage/upload.go`、`backend/internal/outbound/reference_retry.go`、`backend/internal/generation/seedance_preupload.go` 和两个桌面入口。前端继续使用同一套任务失败提示。Go 测试引入 testify v1.11.1，仅用于测试断言。

## 2026-12-13 · Windows 桌面宿主

固定使用 [MyGo v1.0.0-beta.11](https://github.com/egoist/mygo/tree/v1.0.0-beta.11)，[MIT 许可](https://github.com/egoist/mygo/blob/v1.0.0-beta.11/LICENSE)，Copyright (c) 2026 MyGo contributors。[独立模块](../backend/cmd/desktoplab/go.mod) 固定依赖，Windows 包在 `agent-host/licenses/go` 携带实际依赖的声明。千寻聚合实现宿主、原生桥接、工作区与安装器，继续使用历史 React 界面、Go 业务模块和已有品牌资源。

## 2026-12-13 · QTV-AUDIO-002 的来源

核对 [固定提交](https://github.com/glanderness/BeefTV/commit/4d58a22d8ea613127cbfe371ec6e8d57d40fea90) 的父提交为上述历史基座，并读取该提交的 [MIT 许可](https://github.com/glanderness/BeefTV/blob/4d58a22d8ea613127cbfe371ec6e8d57d40fea90/LICENSE)。保留原有版权和通知，按以下范围选择性合入。其后的许可变更和受限新代码未纳入本批。

- 后端使用 `backend/internal/generation/{audio.go,audio_sse.go,audio_sse_test.go,protocol.go}` 的音乐格式、音频事件完成检查与协议分支。测试源与生产域名断言调整为千寻聚合，拒绝把既往域名认证为本站。
- 协议使用 `plugin-packages/openai-audio/manifest.json` 及其现有 `docs/interface.md` 的对应定义。内置插件包从本次源码生成。
- 前端使用 `web/src/lib/{audio-generation.ts,audio-speech-events.ts}`、`web/src/services/api/{audio.ts,channel-transport.ts}` 和 `web/test/{audio-generation.test.ts,audio-speech-events.test.ts}`。沿用千寻登录和原有自选渠道边界。
- 不采用上游版本号、发布记录、验收数据或推广素材。请求参数与测试服务验收不证明本站已提供真实 Music3 服务。

## P1首批改造

| 功能ID | 实现与依据 | 许可/验证状态 |
| --- | --- | --- |
| QTV-RELEASE-001 | 在MIT基座上增加产品身份，修改本地窗口、默认外观、安装/产物名和CLI定位；按用户指定品牌独立编写改动 | 保留原有源码许可；首批行为测试和前端构建已记录，全部品牌入口尚未完成 |
| QTV-LOCAL-001、QTV-LOCAL-004 | 独立默认目录，桌面和CLI共用定位，保持原软件存储指针；修正迁移目录追加名称 | 有真实文件/运行态发现回归；不把目录变更当作云同步功能 |
| QTV-RELEASE-002、QTV-RELEASE-003 | 调整签名更新包布局、明确feed/公钥配置、隔离发布输入中的用户数据；正式云发布入口在P7迁移前显式停止 | 有签名、布局、用户数据保护和配置回归；正式发布器/历史升级夹具尚待迁移 |

## 官网品牌素材

- 原图URL：`https://qianxunjuhe.com/branding/qianxun-logo-0cb9cc708eb7.jpg`，由官网公开状态接口的 `logo` 字段确认。
- 原图SHA256：`0cb9cc708eb7a22dbd52416d3a8dbf527d9198e3cab463320a1b525a797fa80d`。
- 原图保存在 `assets/qianxun-logo.jpg` 与 `web/public/qianxun-logo.jpg`，两个文件与原图逐字节一致。
- 官网favicon来自现有网站资产 `qianxun-favicon-0cb9cc708eb7.ico`，保存在 `assets/qianxun-favicon.ico` 和 `web/public/qianxun-favicon.ico`。
- `assets/qianxun-app-icon.png` 从原JPG解码后转PNG，只在上下添加白色留白以形成方形；已验证中间原图区域像素与原JPG解码一致，没有裁切、重绘或改色。
- 本批曾创建的自制Logo文件已全部移除，不作为产品素材采用。用户要求使用官网Logo，后续不得自行替换图形。
- 品牌素材的沿用依据部署所有者的明确指示；代码开源许可不自动扩大商标或其他独立素材的授权范围。

## 保留的技术兼容标识

2026-12-09界面修复批次：`83d9c04201fbe33f7d7b5d970817aaa657000697`（正式版v2.9.1）和 `04ec25c156c3a3e648ff7ecf8038178a3d07fcf1`（查询时主分支）仅作功能对照，没有从其复制新增实现。千寻TV的0.1.x更新日志为独立发布记录；历史基座的上游记录移动到 `planning/UPSTREAM_CHANGELOG.md` 作为来源资料，退出产品展示。具体差异见 [最新版对比](LATEST_UPSTREAM_COMPARISON.md)。

Go模块路径 `infinite-canvas/backend`、历史插件协议/后缀、部分 `BEEFTV_*` 与 `X-Beeftv-*` 本地接口标识暂保留，避免把品牌替换混同于协议迁移。它们不代表继续信任原官方账户或更新服务；云连接、用户可见入口及相关兼容迁移仍须按P1/P2完成。

FFmpeg及其他第三方依赖继续按各自实际许可证处理，完整安装包的许可证、对应源码和二进制匹配审核尚未完成。

### HappyWan 视频模型

对照 BeefTV 主干 `17f487e8` 的视频模型功能说明和千寻聚合百炼兼容接口。沿用本仓库的模型合同、视频设置、任务轮询、恢复与下载机制，按千寻网关协议实现。未引入该上游版本的源文件、账户服务或发布配置。
