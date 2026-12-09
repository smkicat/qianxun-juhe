# 千寻聚合

![千寻聚合](assets/brand/qianxun-juhe/qianxun-wordmark-light.png)

面向 AI 视频创作的本地桌面工作台。项目、素材、剪辑和导出保存在自己的电脑；默认连接[千寻聚合](https://qianxunjuhe.com)，也支持原有第三方模型服务。

当前为开发验收版本。Windows 已完成本机安装、浏览器授权、真实视频生成、播放和保存验证；macOS、签名发布及部分新版功能仍在实施，不能将此版本视为全部功能已完成的正式发行版。

## 当前能力

- 画布、项目与素材管理，本地编辑、剪辑和导出。
- 浏览器授权登录千寻账号，退出、改密或撤销授权后断开。
- 自定义服务地址、API Key、模型和协议；图片、音频等能力可配置第三方服务。
- 默认浅色，支持深色模式；独立账号入口和千寻聚合自身版本日志。
- Windows 透明应用图标与系统托盘，提供显示、隐藏和退出菜单。

## 源码和实施状态

千寻聚合基于 [glanderness/BeefTV](https://github.com/glanderness/BeefTV) 在历史提交 [`2327ee2d80282b10dd8bef0f26b48990d46f5c3b`](https://github.com/glanderness/BeefTV/commit/2327ee2d80282b10dd8bef0f26b48990d46f5c3b)（v1.7.26）发布的 MIT 许可代码二次开发，在本仓库 `main` 上独立维护，开发起点为该固定历史提交。

后续上游内容按功能需求研究，当前未直接合入其限制许可的新增实现。每项后续引入内容须记录来源及实际适用许可；历史 MIT 基座不自动授权所有后续代码。本项目独立维护，不代表 BeefTV 官方产品或官方背书。

- [完整实施方案](QIANXUNTV_PLAN.md)
- [实施记录](planning/IMPLEMENTATION_PROGRESS.md)
- [完整功能矩阵](planning/FEATURE_MATRIX.md)
- [最新版功能对照](planning/LATEST_UPSTREAM_COMPARISON.md)
- [Windows 实际验收](planning/WINDOWS_ACCEPTANCE.md)
- [来源与许可证记录](planning/SOURCE_PROVENANCE.md)
- [打包发布与下载中心方案](planning/SIGNING_RELEASE_PLAN.md)

## 本地开发和构建

前端使用 Bun，后端 Go 版本以 `backend/go.mod` 为准；桌面外壳使用 Wails v2。构建入口为 `scripts/build-beeftv-release.sh`，安装包入口为 `scripts/package-desktop-installer.py`。历史脚本和技术标识保留兼容，不代表对外软件名称。

Windows 完整分发包运行 `scripts\build-qianxun-windows.cmd`，在 `dist/` 生成正式压缩 EXE、更新 ZIP 及终端 SHA256 输出。入口仅对本次 PowerShell 构建进程设置执行策略，不修改系统持久配置。需要 Go、Bun、Node 24.15.0、Python、UCRT GCC 与 NSIS；脚本会检查本机条件，不自动购买或安装付费服务。GitHub 的 “Build Qianxun Juhe release draft” 工作流手动触发，版本须与 VERSION 一致，产物直接进入草稿 Release。

macOS Apple 芯片与 Intel 构建先作为预览版，尚未经用户侧真实 Mac 交互安装验收。安装与更新说明见 [安装指南](docs/desktop-install.md)。

本地调试数据放在 Git 忽略的 `.local/` 下。不要提交真实账号凭据、API Key、数据库、生成媒体或安装产物。

## 品牌素材

官网原始 Logo、透明图标、浅深主题字标、多尺寸 ICO 和 PNG 均保存在 [品牌素材目录](assets/brand/qianxun-juhe/README.md)，可用于客户端、网站及其他界面。Windows 可用 `scripts/export-qianxun-brand.ps1` 重新导出。

软件和网站小图标只使用桥梁无限符号，不包含中文字标。软件内部继续沿用原有数据目录和可执行文件标识，保留已创建项目及登录状态。

## 许可证

保留 [MIT LICENSE](LICENSE)、[第三方声明](THIRD_PARTY_NOTICES.md)及各依赖的许可证。历史上游来源名称和版权声明不属于产品界面品牌，仍按相应许可保留。媒体工具和其他打包组件适用各自许可，不能仅凭根目录 MIT 声明推断全部分发物的许可。

适用 MIT 的历史代码允许商业使用、修改和分发，须保留原版权及许可声明。FFmpeg 等第三方组件继续遵循各自许可及对应源码分发要求；完整安装包的许可证审核仍在实施，不将源码公开等同于全部二进制分发义务已完成。
