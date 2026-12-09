# 千寻TV 实施记录

主方案：[千寻TV完整实施方案](../QIANXUNTV_PLAN.md)。功能状态：[功能验收矩阵](FEATURE_MATRIX.md)。

## 记录规则

按实际发生的操作更新本文件，区分规划、代码实现、测试通过和正式发布。用户已授权保存本地方案并开始实施；未授权直接公开推送、生产发布或购买签名服务。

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

