<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/brand/qianxun-juhe/qianxun-wordmark-dark.png">
  <img src="assets/brand/qianxun-juhe/qianxun-wordmark-light.png" alt="千寻聚合" width="300">
</picture>

# 千寻聚合

面向 AI 视频创作的开源桌面工作台。从提示词、参考素材到视频生成，再到本地画布整理、剪辑和导出，在自己的电脑上完成创作。默认连接[千寻聚合](https://qianxunjuhe.com)，同时保留第三方 API 和自定义模型渠道接入能力。

**[下载客户端](https://qianxunjuhe.com/downloads) · [图文使用教程](https://qianxunjuhe.com/guide/client-qianxun) · [版本发布](https://github.com/smkicat/qianxun-juhe/releases) · [安装说明](docs/desktop-install.md)**

## 下载与安装

| 平台 | 分发方式 | 当前状态 |
| --- | --- | --- |
| Windows x64 | EXE 安装包；ZIP 用于便携使用与应用内更新 | v0.2.4 已发布，完成正式包安装、登录与项目保留、浅色搜索框验收 |
| macOS Apple Silicon / Intel | DMG 安装包；ZIP 用于应用内更新 | v0.2.4 预览版，两种架构均已构建，尚无真实 Mac 安装与交互验收 |

优先从[官网发布中心](https://qianxunjuhe.com/downloads)下载，macOS 默认选择 Apple Silicon（ARM64），Intel 用户可在下拉框切换。网络不畅时，可使用页面中的 GitHub 备用下载，并核对对应文件的 SHA256。

当前采用自由分发模式：Windows 没有付费发布者证书，macOS 未经过 Apple 公证，首次安装可能出现系统提示。安装步骤、系统依赖和数据目录见[安装说明](docs/desktop-install.md)。

## 第一次生成 AI 视频

1. **安装并打开客户端**，进入账号入口，选择登录千寻聚合。
2. **在浏览器完成授权**，返回软件即可使用账号支持的模型，无需手动粘贴千寻聚合 API Key。
3. **新建项目和画布**，选择视频生成能力，填写提示词；按模型要求添加图片或视频参考素材。
4. **选择模型与参数后提交**，在任务中查看进度，完成后预览、保存视频，再按需要进入剪辑和导出。

完整操作见[图文教程](https://qianxunjuhe.com/guide/client-qianxun)。模型调用按所接服务的规则计费；软件开源不代表第三方模型免费。

默认浏览器未打开或不兼容时，可在客户端等待授权区域点击“复制登录链接”，粘贴到 Edge、Chrome 等浏览器继续。请核对网页与软件的授权码一致，完成后返回软件；链接仅本次登录有效，取消或过期后需重新发起。

## 当前能力

| 能力 | 说明 |
| --- | --- |
| AI 创作 | 在画布中组织提示词与参考素材，发起生成任务并保存结果 |
| 第三方接入 | 保留服务地址、API Key、模型和协议配置，可接入图片、音频等第三方服务 |
| 本地工作区 | 项目、素材和剪辑数据保存在本机；未登录也可编辑、剪辑和导出，不自动跨电脑同步 |
| 千寻账号 | 浏览器授权登录；查看积分余额、抵扣券余额、使用任务与财务记录 |
| 安装与更新 | 官网下载、GitHub 备用下载及应用内更新；更新清单使用项目自有签名校验 |
| 桌面体验 | 默认浅色，可切换深色；Windows 关闭窗口隐藏到系统托盘，最小化进入任务栏 |
| 可选深度捕捉 | 首次使用时确认下载组件与模型，展示下载量和空间需求；普通视频生成无需安装 |

千寻登录授权持续保留，直到退出登录、修改账号密码或撤销授权。项目保存在本机并不意味着模型推理全部离线：使用在线模型时，提示词及所需参考素材会发送给所选服务。

Windows v0.2.3 已完成本机升级保留登录和项目、1080p 视频深度处理及播放验证。完整范围和仍待验收的能力见[功能矩阵](planning/FEATURE_MATRIX.md)与[Windows 验收记录](planning/WINDOWS_ACCEPTANCE.md)，不以构建成功代替所有平台的实际验收。

## 源码和实施状态

千寻聚合基于 [glanderness/BeefTV](https://github.com/glanderness/BeefTV) 在历史提交 [`2327ee2d80282b10dd8bef0f26b48990d46f5c3b`](https://github.com/glanderness/BeefTV/commit/2327ee2d80282b10dd8bef0f26b48990d46f5c3b)（v1.7.26）发布的 MIT 许可代码二次开发，在本仓库 `main` 上独立维护，开发起点为该固定历史提交。

该固定历史提交是源码起点，后续上游版本用于功能研究和对照，没有直接以其最新分支作为基座。每项后续引入的内容须记录来源与适用许可，历史 MIT 许可不自动适用于上游之后的全部新增代码。本项目独立维护，不代表 BeefTV 官方产品或官方背书。感谢上游作者与贡献者。

- [完整实施方案](QIANXUNTV_PLAN.md)
- [实施记录](planning/IMPLEMENTATION_PROGRESS.md)
- [完整功能矩阵](planning/FEATURE_MATRIX.md)
- [最新版功能对照](planning/LATEST_UPSTREAM_COMPARISON.md)
- [Windows 实际验收](planning/WINDOWS_ACCEPTANCE.md)
- [来源与许可证记录](planning/SOURCE_PROVENANCE.md)
- [打包发布与下载中心方案](planning/SIGNING_RELEASE_PLAN.md)

## 本地开发和构建

前端使用 **React / TypeScript / Bun**，本地后端使用 **Go / SQLite**，桌面外壳使用 **Wails v2**。Go 版本以 [backend/go.mod](backend/go.mod) 为准，依赖版本以各目录锁文件为准。

```powershell
git clone git@github.com:smkicat/qianxun-juhe.git
cd qianxun-juhe
scripts\build-qianxun-windows.cmd
```

Windows 完整分发包运行 `scripts\build-qianxun-windows.cmd`，在 `dist/` 生成正式压缩 EXE、更新 ZIP 及终端 SHA256 输出。入口仅对本次 PowerShell 构建进程设置执行策略，不修改系统持久配置。需要 Go、Bun、Node 24.15.0、Python、UCRT GCC 与 NSIS；脚本会检查本机条件，不自动购买或安装付费服务。GitHub 的 “Build Qianxun Juhe release draft” 工作流手动触发，版本须与 VERSION 一致，产物直接进入草稿 Release。

GitHub Actions 同时提供 Windows、macOS ARM64 和 macOS Intel 构建。构建、预览、镜像激活与正式发布是分开的步骤，详见[发布方案](planning/SIGNING_RELEASE_PLAN.md)与[工作流目录](.github/workflows)。

本地调试数据放在 Git 忽略的 `.local/` 下。不要提交真实账号凭据、API Key、数据库、生成媒体或安装产物。

## 品牌素材

官网原始 Logo、透明图标、浅深主题字标、多尺寸 ICO 和 PNG 均保存在 [品牌素材目录](assets/brand/qianxun-juhe/README.md)，可用于客户端、网站及其他界面。Windows 可用 `scripts/export-qianxun-brand.ps1` 重新导出。

软件和网站小图标只使用桥梁无限符号，不包含中文字标。软件内部继续沿用原有数据目录和可执行文件标识，保留已创建项目及登录状态。

## 许可证

保留 [MIT LICENSE](LICENSE)、[第三方声明](THIRD_PARTY_NOTICES.md)及各依赖的许可证。历史上游来源名称和版权声明不属于产品界面品牌，仍按相应许可保留。媒体工具和其他打包组件适用各自许可，不能仅凭根目录 MIT 声明推断全部分发物的许可。

适用 MIT 的历史代码允许商业使用、修改和分发，须保留原版权及许可声明。FFmpeg、模型和其他第三方组件继续遵循各自许可及对应源码分发要求；分发记录与源码获取方式见[第三方声明](THIRD_PARTY_NOTICES.md)，不将源码公开等同于全部二进制分发义务已完成。

## 反馈问题

请通过本仓库 Issues 提供软件版本、系统与架构、复现步骤及脱敏截图。勿公开账号凭据、API Key、私钥或含敏感内容的诊断信息。
