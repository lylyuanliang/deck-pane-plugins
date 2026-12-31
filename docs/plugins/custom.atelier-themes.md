# 质感美学主题集（`custom.atelier-themes`）

> 四套质感主题：暖纸奶油、深海午夜、赛博霓虹、复古琥珀终端。

| 项 | 值 |
| :--- | :--- |
| 插件 id | `custom.atelier-themes` |
| 版本 | 1.0.2 |
| npm 包 | [`@deckpane/themes-atelier`](https://www.npmjs.com/package/@deckpane/themes-atelier/v/1.0.2) |
| 作者 | Deck Pane |
| 标签 | theme、dark、minimal |
| 权限 | 无 |
| 能力 | 主题 ×4 |

## 三种安装方式

### 1. 插件市场安装（推荐）

Deck Pane → 设置 → 插件管理 → 发现 → 搜索本插件名 → 点「安装」。

这条路会校验 sha512、处理权限确认，并在有新版本时提醒你（不会自动安装）。

### 2. npm 安装

```powershell
npm install @deckpane/themes-atelier@1.0.2
```

拉下来的是包内容（`manifest.json` / `dist/` / `icon.png`），把它整个放到用户插件目录即可：

```text
<应用安装目录>\plugins\custom.atelier-themes\
```

### 3. 手动安装（下载 tgz）

- 下载：[deckpane-themes-atelier-1.0.2.tgz](https://github.com/lylyuanliang/deck-pane-plugins/releases/latest/download/deckpane-themes-atelier-1.0.2.tgz)
- 校验：见 [Release 页面](https://github.com/lylyuanliang/deck-pane-plugins/releases/latest) 的 `SHA256SUMS.txt`

1. 解压 tgz，得到 `manifest.json` 所在目录
2. 整个目录放到 `<应用安装目录>\plugins\custom.atelier-themes\`
3. 应用 → 设置 → 插件管理 → 热重载插件

## 主题

| 主题 | 名称 |
| :--- | :--- |
| `warm-sage-paper` | 暖纸奶油 · 鼠尾草森系 |
| `midnight-aurora` | 深海午夜 · 极光暗色 |
| `cyber-neon-carbon` | 赛博霓虹 · 微光暗黑 |
| `retro-amber-terminal` | 复古琥珀 · 终端极客 |

## 插件说明（包内 DETAIL.md）

# 质感美学主题集 / Atelier Themes

一次性为 Deck Pane 带来 4 套风格鲜明、开箱即用的桌面主题预设，覆盖明暗两极与极客/森系质感。

## 包含主题

- **暖纸奶油 · 鼠尾草森系**（`warm-sage-paper`）：柔和暖纸底色搭配鼠尾草绿强调色，适合长时间阅读与整理。
- **深海午夜 · 极光暗色**（`midnight-aurora`）：低对比深蓝灰背景配极光青绿高亮，夜间护眼不刺眼。
- **赛博霓虹 · 微光暗黑**（`cyber-neon-carbon`）：碳黑基底结合霓虹紫粉点缀，呈现克制的未来感。
- **复古琥珀 · 终端极客**（`retro-amber-terminal`）：经典琥珀单色终端配色，致敬老式 CRT 命令行界面。

## 使用方法

安装启用后，在「设置 → 外观 → 主题风格」中直接选择上述任意一套主题即可实时生效。

## 权限说明

本插件为纯主题包，**不申请任何系统权限**（`permissions: []`），不联网、不读取本地文件、不访问剪贴板。

## 卸载

在「设置 → 插件管理」中卸载。卸载后若当前正在使用本主题包，宿主会自动回退至默认主题，不会删除任何卡片与布局数据。

---

<!-- 本文件由 scripts/render-plugin-docs.mjs 生成，源文件在 plugins/themes-atelier/ -->
