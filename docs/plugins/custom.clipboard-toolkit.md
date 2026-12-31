# 剪贴板工具箱 · 开发者瑞士军刀（`custom.clipboard-toolkit`）

> 智能识别剪贴板内容，提供 JSON、JWT/编解码、时间戳、命名转换、文本清理与哈希/UUID 生成。

| 项 | 值 |
| :--- | :--- |
| 插件 id | `custom.clipboard-toolkit` |
| 版本 | 1.0.1 |
| npm 包 | [`@deckpane/clipboard-toolkit`](https://www.npmjs.com/package/@deckpane/clipboard-toolkit/v/1.0.1) |
| 作者 | Deck Pane |
| 标签 | tools、dev、offline |
| 权限 | `clipboard.read`、`clipboard.write` |
| 能力 | 卡片 ×1 |

## 三种安装方式

### 1. 插件市场安装（推荐）

Deck Pane → 设置 → 插件管理 → 发现 → 搜索本插件名 → 点「安装」。

这条路会校验 sha512、处理权限确认，并在有新版本时提醒你（不会自动安装）。

### 2. npm 安装

```powershell
npm install @deckpane/clipboard-toolkit@1.0.1
```

拉下来的是包内容（`manifest.json` / `dist/` / `icon.png`），把它整个放到用户插件目录即可：

```text
<应用安装目录>\plugins\custom.clipboard-toolkit\
```

### 3. 手动安装（下载 tgz）

- 下载：[deckpane-clipboard-toolkit-1.0.1.tgz](https://github.com/lylyuanliang/deck-pane-plugins/releases/latest/download/deckpane-clipboard-toolkit-1.0.1.tgz)
- 校验：见 [Release 页面](https://github.com/lylyuanliang/deck-pane-plugins/releases/latest) 的 `SHA256SUMS.txt`

1. 解压 tgz，得到 `manifest.json` 所在目录
2. 整个目录放到 `<应用安装目录>\plugins\custom.clipboard-toolkit\`
3. 应用 → 设置 → 插件管理 → 热重载插件

## 卡片

| 卡片类型 | 标题 | 默认尺寸 | 渲染 |
| :--- | :--- | :--- | :--- |
| `clipboard-toolkit` | 开发者瑞士军刀 | 336×352 | 沙箱 iframe |

### 可配置项

| 设置项 | 类型 | 默认值 | 可选值 |
| :--- | :--- | :--- | :--- |
| 聚焦/打开抽屉时自动读取最新剪贴板 | boolean | `true` | - |
| 剪贴板更新时提示或自动载入 | boolean | `true` | - |
| 默认开启转换后自动复制回剪贴板 | boolean | `true` | - |
| JSON 美化缩进 | select | `"2"` | 2 空格（2）、4 空格（4）、Tab 制表符（tab） |
| 时间转换默认时区 | select | `"beijing"` | 北京时间 (UTC+8)（beijing）、本机系统时区（local）、标准时间 (UTC)（utc） |

## 插件说明（包内 DETAIL.md）

# 剪贴板工具箱 · 开发者瑞士军刀

专为桌面双态工作台打造的离线开发者文本处理工具箱，深度适配 Deck Pane 明暗主题、字体缩放、实时剪贴板事件、宿主主题化右键菜单与消息总线。

## 核心亮点

- **智能识别与一键推荐**：自动嗅探编辑区内的 JSON（含语法错位行列定位）、JWT Token（自动解析 `iat`/`exp` 与过期状态）、10/13 位时间戳、日期时间、URL/Query 参数、Base64、Unicode 转义、转义字符串、颜色值（带色块预览）与多行文本，直接给出 1~2 个一键推荐胶囊按钮。
- **6 大类 40 项高频开发工具**（支持 `Ctrl+K` 跨分类关键词模糊搜索）：
  - **JSON**：美化（可配 2/4 空格或 Tab）、压缩、递归 Key 字典序排序（Diff 神器）、JSON ↔ Query 参数互转、转义/反转义。
  - **编码**：JWT 解码、URL 结构解析、Base64（UTF-8 / URL-Safe）、URL 编解码、Unicode（`\uXXXX` ↔ 中文）、HTML 实体编解码。
  - **时间**：时间戳 ↔ 日期智能互转、转 10 位秒戳 / 13 位毫秒戳 / ISO-8601、一键插入当前时间（可配北京时间 UTC+8 / 本地时区 / UTC）。
  - **命名**：多行逐行转换 `camelCase` / `PascalCase` / `snake_case` / `kebab-case` / `UPPER_CASE` / `Title Case`。
  - **清理**：去空行与多余空格、行去重、自然升序/降序、转 SQL `IN (...)` 列表、提取全部 URL、提取邮箱与 IPv4。
  - **哈希/生成**：SHA-256、SHA-1、纯 JS RFC 1321 MD5（UTF-8）、HEX/RGB/HSL 颜色互转、UUID v4 与 32 位随机 Hex Token。
- **深度融入宿主体验**：
  - 实时监听宿主 `clipboard.updated`、`drawer.shown`、`window.focus` 事件；若编辑区有手动未保存内容，改为温和提示条防止误覆盖。
  - 点击「历史」或右键编辑区呼出宿主主题化菜单，可速选最近 6 条文本/链接剪贴板历史。
  - 支持多步撤销/重做、转换后自动写回剪贴板，以及一键「存星标」永久保存到 Deck Pane 剪贴板历史。
  - 声明完整 `busContract`，支持 AI 卡片与外部网关直接调用 `clipboard_toolkit.inspect` / `clipboard_toolkit.transform` / `clipboard_toolkit.get_text` / `clipboard_toolkit.set_text`。

## 权限说明

- `clipboard.read`：读取最新剪贴板与最近文本历史，用于自动载入与快捷切换。
- `clipboard.write`：将转换结果写回系统剪贴板，或存入 Deck Pane 剪贴板星标历史。
- 完全离线纯本地运行，不声明网络权限，不上传也不落盘任何剪贴板正文。

---

<!-- 本文件由 scripts/render-plugin-docs.mjs 生成，源文件在 plugins/custom.clipboard-toolkit/ -->
