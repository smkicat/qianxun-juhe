# 随包许可与对应源码核对记录

## v0.2.1 自行构建与来源闭合

- 三平台最终运行时对应提交 `71e1f1f0919b842cb457470dc87553920e584875`。客户端源码包 77334673 字节，SHA256 `c0f10cc0c0beca36d03394d26d7c950dbbe44e8031477aaf0054ed06b8d21d07`；PAX 注明运行时提交，`RELEASE_SOURCE_PROVENANCE.json` 另注明验证提交 `4c3903a9993b5e74d8466c56d2987184c73f7c9f` 及仅测试/验收文档的更新，未修改运行时源码。
- B 节点七个客户端发布文件与 GitHub 实际附件 digest 一致，三份平台更新清单通过本机、公服下载和服务器 Ed25519 验证；Windows 应用内 v0.2.0→v0.2.1、官方安装器覆盖安装、长期登录保留和既有视频播放均已实机验收，细节及边界见 `planning/WINDOWS_ACCEPTANCE.md`。最终发布收据单独记录所有文件与清单哈希；未宣称 Mac 真机验收或全量上游功能覆盖。

- 已改为自行构建媒体组件 v0.2.1-3，移除预编译 npm core 与 Gyan Windows 包。21 个 Git 输入（含子模块）和 SDK SDL2 源码包全部固定，锁文件为 `release/media-sources.lock.json`，运行时与源码哈希映射为 `release/media-runtime.json`。
- 实际对应源码包 147912711 字节，SHA256 `6cd799d29930c6e33894e75982ae4f2b35977ddfaa8d497f70bb11be652b104c`，包括 FFmpeg、全部外部库、SDL2 原包及解包、Emscripten 源码、不可变 SDK 镜像引用和本次构建脚本。未宣称发行版编译器包更新后仍可逐字节复现。
- Windows FFmpeg/ffprobe 8.0.1 与 x264/x265 自建成功。x265 原始 pkg-config 私有链接项自动带入共享 libgcc_s，已在明确记录的构建脚本中改用静态 libgcc_eh；检查最终 PE 导入表仅含 Windows 系统 DLL。
- 新 Windows 运行时已通过实际 H.264 编码与元信息读取，以及隔离系统 PATH 的 HEVC 转 H.264、音频元信息、拒绝联网播放列表三个原生回归。第三轮补入同一来源锁内的静态 zlib，实际生成并解码 64×48 PNG，补齐第二轮漏掉的图像能力；PE 系统 DLL 检查继续通过。
- 浏览器 core 的 ESM/UMD Wasm 字节一致，SHA256 `9f57947a5bd530d8f00c5b3f2cb2a3492faa7e5d823315342d6a8656d0a6b7b7`。实际加载两种 JS 包装，完成 H.264、AAC、视频拼接、libass 字幕烧录及结果元信息检查；这是 core 的本机 Node 执行验证，未冒充浏览器交互验收。
- 随媒体 ZIP 保留各源码库的 LICENSE/COPYING/NOTICE、来源锁、SOURCE.json 和索引，包括 ffmpeg.wasm 包装层和 Emscripten 运行时代码的根许可。Mac 预览版的同提交 FFmpeg 源码与无外部库构建脚本也在源码包内。
- 已收集 Windows 当前 Go 图的 46 个模块与 Go 自身许可；前端当前生产依赖图 1196 个包无缺失声明。省略根许可文件的 npm 包使用精确版本、原始许可声明与哈希校验的上游文本补齐，不把许可参考提交冒充包源码版本。安装器实际收集结果仍需在各平台最终构建检查。
- 第二轮三个媒体文件已在视频 B 节点与 GitHub 核对完整大小和 SHA256，视频节点真实 ZIP 范围请求通过；第三轮替换源包和原生组件后重新核验，最终桌面发布另记。
- 第三轮 `media-v0.2.1-3` 三个文件共 181946012 字节，B 节点发布前整文件校验与 GitHub 实际附件 digest 均匹配；公开原生 ZIP 请求实测 206、application/zip、`Content-Range: bytes 0-15/23614602`。云端运行 `48413838403` 已成功构建三平台完整包，运行时源码提交固定为 `71e1f1f0919b842cb457470dc87553920e584875`。
- 实际 Agent 随包测试 3 项、27 个断言通过，包括完整 Node、生产依赖与三类许可索引，以及启动后零模型请求。许可收集器只读重复文件与 npm buffer 包解析回归、容量/保留/不可覆盖且不删除旧文件回归均通过。74 个补充声明引用已核对暂存 Git blob 的真实字节，禁止 Git 换行转换改变原文哈希。
- 本次处理不构成整包的法律认证，不改变原历史 MIT 基座或其他组件各自条款；高级功能矩阵及 Mac 真机限制仍按原验收记录。

## v0.2.0 历史核对与当时缺口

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
