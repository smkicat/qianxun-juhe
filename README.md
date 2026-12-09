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

使用指定的历史 MIT 提交 `2327ee2d80282b10dd8bef0f26b48990d46f5c3b` 作为基座，在 `main` 上继续开发。后续上游内容仅作功能研究，未直接把当前限制许可的源码并入本基座。

- [完整实施方案](QIANXUNTV_PLAN.md)
- [实施记录](planning/IMPLEMENTATION_PROGRESS.md)
- [完整功能矩阵](planning/FEATURE_MATRIX.md)
- [最新版功能对照](planning/LATEST_UPSTREAM_COMPARISON.md)
- [Windows 实际验收](planning/WINDOWS_ACCEPTANCE.md)
- [来源与许可证记录](planning/SOURCE_PROVENANCE.md)

## 本地开发和构建

前端使用 Bun，后端 Go 版本以 `backend/go.mod` 为准；桌面外壳使用 Wails v2。构建入口为 `scripts/build-beeftv-release.sh`，安装包入口为 `scripts/package-desktop-installer.py`。历史脚本和技术标识保留兼容，不代表对外软件名称。

本地调试数据放在 Git 忽略的 `.local/` 下。不要提交真实账号凭据、API Key、数据库、生成媒体或安装产物。

## 品牌素材

官网原始 Logo、透明图标、浅深主题字标、多尺寸 ICO 和 PNG 均保存在 [品牌素材目录](assets/brand/qianxun-juhe/README.md)，可用于客户端、网站及其他界面。Windows 可用 `scripts/export-qianxun-brand.ps1` 重新导出。

软件和网站小图标只使用桥梁无限符号，不包含中文字标。软件内部继续沿用原有数据目录和可执行文件标识，保留已创建项目及登录状态。

## 许可证

保留 [MIT LICENSE](LICENSE)、[第三方声明](THIRD_PARTY_NOTICES.md)及各依赖的许可证。历史上游来源名称和版权声明不属于产品界面品牌，仍按相应许可保留。媒体工具和其他打包组件适用各自许可，不能仅凭根目录 MIT 声明推断全部分发物的许可。
