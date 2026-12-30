<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/brand/qianxun-juhe/qianxun-wordmark-dark.png">
  <img src="assets/brand/qianxun-juhe/qianxun-wordmark-light.png" alt="千寻聚合" width="300">
</picture>

# 千寻聚合

千寻聚合是一款开源的 AI 视频创作桌面工作台。你可以从一句创意开始，在画布上整理分镜、角色和参考素材，生成视频与配音，再用本机时间线剪辑并导出成片。

**[下载 Windows x64 · v0.3.20](https://github.com/smkicat/qianxun-juhe/releases/download/v0.3.20/QianxunJuhe-v0.3.20-windows-amd64-setup.exe)** · [官网下载中心](https://qianxunjuhe.com/downloads) · [校验文件](https://github.com/smkicat/qianxun-juhe/releases/download/v0.3.20/SHA256SUMS.txt) · [发布说明与源码](https://github.com/smkicat/qianxun-juhe/releases/tag/v0.3.20) · [图文教程](https://qianxunjuhe.com/guide/client-qianxun)

## v0.3.20 更新

- **HappyWan 视频生成**。在千寻聚合渠道刷新模型列表，选择账号可用的 HappyWan 或 HappyWan Prime。创作页和画布支持 2–45 秒或智能时长、首尾帧、多素材参考、编辑与延长。Prime 还支持 4K HDR。
- **任务恢复**。恢复时继续查询原百炼任务。勾选「返回尾帧」后，可在任务详情查看尾帧图片。

## v0.3.19 更新

- **邀请好友**。打开「个人中心 → 邀请推广」，复制邀请码或推广链接，也可让好友扫码注册，或生成并保存分享海报。邀请人数、抵扣券奖励和发放明细在客户端内查看。
- **奖励规则**。活动开放时可分享，奖励金额与资格以网关为准。邀请奖励为模型抵扣券，不可提现。

## 安装与更新

Windows x64 需要 WebView2。安装包未签名，系统可能提示「未知发布者」。请在下载目录运行以下命令，将结果与 [SHA256SUMS.txt](https://github.com/smkicat/qianxun-juhe/releases/download/v0.3.20/SHA256SUMS.txt) 中同名文件的校验值核对。

```powershell
Get-FileHash .\QianxunJuhe-v0.3.20-windows-amd64-setup.exe -Algorithm SHA256
```

**选择新的空目录安装，并保留原安装目录及其 `data` 文件夹。** 新版使用独立工作区，不会导入以前的项目、素材或账号设置。已有程序运行时，请先保存工作并从系统托盘退出。

从 v0.3.14 起，点击版本号旁的更新按钮可检查新版。看到更新说明后，可选「稍后再说」或「下载新版」。下载由系统浏览器处理，应用不会自动关闭或安装。

macOS 提供 [Apple Silicon 和 Intel 预览版](https://qianxunjuhe.com/downloads)，版本为 v0.2.4，尚未经过 Apple 公证及 Mac 实机验收。详见[安装说明](docs/desktop-install.md)。

## 从创意到成片

1. 在首页输入创意，选择起步模板和导演风格，点击「创建项目」生成可编辑的草稿。也可以直接打开自由画布。
2. 打开「个人中心」，在系统浏览器完成授权。首次登录且账号支持时，默认文本模型优先选择 DeepSeek V4.1 Flash。可在「模型配置」中更改模型或添加第三方服务。
3. 在画布中连接文本、图片、视频或音频节点，核对模型和参考素材后提交。可在「任务中心」查看进度并返回对应画布。
4. 选中视频节点，点击「进入剪辑」。调整片段顺序、音量和字幕后导出 MP4，或单独导出 SRT 字幕和 FCPXML 工程包。

未登录也可以整理本机素材、剪辑和导出。项目与素材保存在本机，不会自动跨设备同步。使用在线模型时，提示词和所需参考素材会发送给所选服务，费用按服务方规则计算。

## 创作工具

| 场景 | 可以做什么 |
| --- | --- |
| 多集短剧 | 在项目树中按集数查找子画布，分别在多个窗口编辑，管理角色定稿、配音及素材版本 |
| 画布创作 | 从节点大纲定位素材，把参考内容加入助手草稿，用快捷指令复用提示词 |
| 视频处理 | 在本机自动拆镜、截帧、裁切、遮挡固定区域，或提取原片里的多条音轨 |
| 时间线剪辑 | 多轨试听、锁定轨道、批量编辑、撤销、设置淡入淡出，使用 FFmpeg 渲染成片 |
| 扩展能力 | 导入本地技能与插件，配置第三方工作流，或通过 MCP 连接外部工具 |

深度捕捉组件按需下载，安装前可在「存储设置」查看下载量和所需磁盘空间。普通视频生成无需安装该组件。

[功能矩阵](planning/FEATURE_MATRIX.md) · [更新历史](CHANGELOG.md) · [实施与性能记录](planning/IMPLEMENTATION_PROGRESS.md) · [Windows 验收记录](planning/WINDOWS_ACCEPTANCE.md)

## 本地开发和构建

Windows 桌面端使用 [MyGo](https://github.com/egoist/mygo)，本机服务使用 Go 和 SQLite，界面使用 React 和 TypeScript。构建环境需要 [Go 1.27.3](backend/cmd/desktoplab/go.mod)、Bun 1.4.5、Node.js 24.15.0、Python 3.12 以上、PowerShell 7、UCRT64 GCC 与 binutils、NSIS 3 和 WebView2。

```powershell
git clone https://github.com/smkicat/qianxun-juhe.git
cd qianxun-juhe/web
bun install --frozen-lockfile
cd ..
python scripts/build-mygo-windows.py
```

构建脚本会校验媒体组件、打包协议插件和助手运行时，执行原生窗口测试及空目录安装验收。安装包输出到 `dist/QianxunJuhe-<版本>-windows-amd64-setup.exe`。

[构建工作流](.github/workflows/mygo-windows.yml) · [发布流程](planning/SIGNING_RELEASE_PLAN.md) · [品牌素材](assets/brand/qianxun-juhe/README.md)

## 来源与许可

千寻聚合基于 [BeefTV 的历史 MIT 版本](planning/SOURCE_PROVENANCE.md) 独立开发。版权与许可见 [LICENSE](LICENSE)、[NOTICE](NOTICE) 和[第三方声明](THIRD_PARTY_NOTICES.md)。FFmpeg、模型及其他第三方组件遵循各自的许可。

## 反馈问题

请通过 [Issues](https://github.com/smkicat/qianxun-juhe/issues) 提供版本号、操作系统、复现步骤和脱敏截图。请勿公开账号凭据、API Key、项目数据或未经脱敏的诊断信息。
