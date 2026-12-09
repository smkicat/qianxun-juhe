# 千寻聚合品牌素材

供客户端、网站及后续其他页面复用。官网原始图保存在 `official-original.jpg`，保留桥梁、无限符号和「千寻聚合」原有字形，没有重新设计 Logo。

| 文件 | 用途 |
| --- | --- |
| `qianxun-mark-light.png` | 浅色背景的透明图标，原有蓝绿配色 |
| `qianxun-mark-dark.png` | 深色背景的透明图标，提亮蓝青色 |
| `qianxun-wordmark-light.png` | 浅色背景的原字形透明字标 |
| `qianxun-wordmark-dark.png` | 深色背景的浅色透明字标 |
| `qianxun-icon-{尺寸}.png` | 正方形透明应用图标，16–1024 像素；180 用于 Apple touch icon，192/512 用于 Web manifest |
| `qianxun-juhe.ico` | 软件与网站共用的多尺寸 ICO |
| `SHA256SUMS.txt` | 导出文件校验值 |

ICO 包含 16、20、24、32、40、48、64、128、256 像素的 32 位透明图标。小尺寸使用 DIB 和 AND 透明掩码，大尺寸使用 PNG 压缩；使用图标主体，避免小尺寸中文字无法识别。保持纵横比，透明正方形画布预留 5% 水平安全边距。

客户端已分别按主题加载图标与字标。定制品牌仍显示其自己的 Logo 和品牌名称。网站 favicon 使用同一 ICO，不依赖深浅色页面背景。

导出过程先尝试内置 imagegen 提取，检查发现透明背景有杂点；最终交付使用官网原图像素做格式导出和去白底，字形和图标几何直接来自原图。深色版本只调整颜色。可在 Windows 重复执行 `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/export-qianxun-brand.ps1` 重建全部最终 PNG/ICO；无需模型调用或第三方图片服务。

软件内部沿用 `QianxunTV` 可执行文件和数据目录标识，以保留既有本机项目及登录状态；对外名称是「千寻聚合」。

素材处理规格：只提取官网原图的桥梁无限符号与「千寻聚合」四字；保留原形状、比例和笔画；移除白底与外围留白；分别提供原蓝绿浅色版、提亮图标与浅色字标的深色版；透明区域不得残留白色杂点。内置 imagegen 用于初稿检查，最终交付使用上述可复现原像素格式导出。小图标不加入文字或额外装饰。
