# v0.2.0 随包许可核对记录

核对日期：2026-12-10。状态：源码可公开，完整二进制安装包仍在发布草稿中。不能把历史 MIT 许可等同于整包第三方组件均为 MIT，也不能据此声称完整安装包的对应源码义务已经完成。

## 已核实

- 唯一开发基座为 glanderness/BeefTV 的历史 MIT 提交 `2327ee2d80282b10dd8bef0f26b48990d46f5c3b`，保留历史提交、MIT、NOTICE 和第三方声明。后来的受限代码没有作为当前分支整体合入。
- 自有公开仓库为 `smkicat/qianxun-juhe`。README、NOTICE、来源记录及客户端更新日志窗口均说明上述来源。
- Windows 安装目录和 Agent 运行目录携带项目 LICENSE、NOTICE、THIRD_PARTY_NOTICES.md；后者也进入更新 ZIP，以免升级丢失声明。
- Windows 托盘使用 energye/systray v1.0.3，Apache-2.0 许可文本已随包。Node 24.15.0 官方运行时的 LICENSE 已随运行时复制。
- Windows 原生 FFmpeg/ffprobe 为 Gyan 8.0.1 essentials 静态构建，其 README 明确为 GPL v3，列出外部依赖及 FFmpeg 源码提交 `894da5ca7d`。下载包 SHA256 为 `e2aaeaa0fdbc397d4794828086424d4aaa2102cef1fb6874f6ffd29c0b88b673`；ffmpeg.exe 为 `5af82a0d4fe2b9eae211b967332ea97edfc51c6b328ca35b827e73eac560dc0d`；ffprobe.exe 为 `192a1d6899059765ac8c39764fc3148d4e6049955956dc2029f81f4bd6a8972d`。README、LICENSE、来源和校验清单已随包。
- macOS 仅打包由固定 FFmpeg 源码自编译的本地 ffprobe，记录配置参数、源码校验值和 LGPL-2.1-or-later 文本；不沿用系统 Homebrew 媒体运行时。双架构云端构建已通过。
- 前端实际加载 `@ffmpeg/core` 0.12.10，包元数据声明 GPL-2.0-or-later；`@ffmpeg/ffmpeg` 包装层的 MIT 不能替代 core 和外部库许可。上游 `v12.15` 标签中的 core/package.json 对应 0.12.10；其构建 Dockerfile 包含 FFmpeg、x264、x265 等第三方来源，部分使用分支而非不可变提交。

## 正式分发前尚须完成

1. 为 Gyan 原生运行时补齐与所分发二进制匹配的对应源码、外部库版本、许可证和构建资料。当前 ZIP 附带的 FFmpeg 提交链接不能单独证明已覆盖所有静态外部库；该版本的公开 Release 附件只有二进制包，尚未取得完整源码集合。
2. 为 ffmpeg.wasm core 补齐实际二进制所对应的源码及构建依赖集合；仅指向仓库首页、同名版本或可变分支不足以证明一一对应。可改为固定所有输入后自建，并一同发布这些输入及构建脚本。
3. 将上述对应源码与许可汇总作为独立、可下载且有 SHA256 的发布文件，同时放视频节点和 GitHub；记录安装包与源码集合的对应关系。
4. 继续核对前端、Agent 和 Go 的锁定依赖、字体和示例素材的实际随包声明；保留欢迎素材的 CC BY 4.0 署名页。

以上是当前材料不足之处，不是认定 Gyan 或 ffmpeg.wasm 上游违反许可。不能在缺少匹配证据时把该项填写为通过。本次不发布最新版本指针或对外安装包；本机构建、私有验收和其余发布设施可继续推进。

## 核对来源

- [FFmpeg 许可与源码分发说明](https://ffmpeg.org/legal.html)
- [Gyan 构建说明](https://www.gyan.dev/ffmpeg/builds/)
- [Gyan 8.0.1 附件](https://github.com/GyanD/codexffmpeg/releases/tag/8.0.1)
- [ffmpeg.wasm 许可说明](https://ffmpegwasm.netlify.app/docs/faq/)
- [v12.15 的 core 元数据](https://github.com/ffmpegwasm/ffmpeg.wasm/blob/v12.15/packages/core/package.json)
- [v12.15 的构建输入](https://github.com/ffmpegwasm/ffmpeg.wasm/blob/v12.15/Dockerfile)
