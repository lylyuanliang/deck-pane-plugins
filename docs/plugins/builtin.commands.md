# 快捷 CLI 命令台（`builtin.commands`）

> 常用命令静默预览末尾 20 行输出，或一键在终端打开。

| 项 | 值 |
| :--- | :--- |
| 插件 id | `builtin.commands` |
| 版本 | 1.1.1 |
| npm 包 | [`@deckpane/plugin-commands`](https://www.npmjs.com/package/@deckpane/plugin-commands/v/1.1.1) |
| 作者 | Deck Pane |
| 标签 | tools、dev |
| 权限 | `shell.launch` |
| 能力 | 卡片 ×1 |

## 三种安装方式

### 1. 插件市场安装（推荐）

Deck Pane → 设置 → 插件管理 → 发现 → 搜索本插件名 → 点「安装」。

这条路会校验 sha512、处理权限确认，并在有新版本时提醒你（不会自动安装）。

### 2. npm 安装

```powershell
npm install @deckpane/plugin-commands@1.1.1
```

拉下来的是包内容（`manifest.json` / `dist/` / `icon.png`），把它整个放到用户插件目录即可：

```text
<应用安装目录>\plugins\builtin.commands\
```

### 3. 手动安装（下载 tgz）

- 下载：[deckpane-plugin-commands-1.1.1.tgz](https://github.com/lylyuanliang/deck-pane-plugins/releases/latest/download/deckpane-plugin-commands-1.1.1.tgz)
- 校验：见 [Release 页面](https://github.com/lylyuanliang/deck-pane-plugins/releases/latest) 的 `SHA256SUMS.txt`

1. 解压 tgz，得到 `manifest.json` 所在目录
2. 整个目录放到 `<应用安装目录>\plugins\builtin.commands\`
3. 应用 → 设置 → 插件管理 → 热重载插件

## 卡片

| 卡片类型 | 标题 | 默认尺寸 | 渲染 |
| :--- | :--- | :--- | :--- |
| `quick-commands` | 快捷命令台 | 304×280 | 沙箱 iframe |

### 可配置项

| 设置项 | 类型 | 默认值 | 可选值 |
| :--- | :--- | :--- | :--- |
| 默认工作目录 | string | `""` | - |
| 执行终端 | select | `"powershell"` | PowerShell（powershell）、PowerShell 7（pwsh）、CMD（cmd） |

## 插件说明（包内 DETAIL.md）

# 快捷 CLI 命令台

将日常高频使用的命令行指令收敛到一张轻量桌面卡片里，支持静默执行预览结果，或一键拉起系统终端运行。

## 它做什么

- **保存常用命令**：支持自定义命令名称、命令内容、默认工作目录与执行终端（PowerShell / PowerShell 7 / CMD）。
- **静默运行与输出预览**：点击「静默运行」无需弹出终端窗口即可在卡片内查看末尾 20 行输出。
- **一键终端打开**：点击「终端」直接在所选 Shell 中打开并执行命令，适合需要交互或持续查看日志的任务。
- **卡片消息总线（`busContract`）**：提供 `commands.list`、`commands.add`、`commands.remove`、`commands.run` 接口，可与 AI 助手及其他卡片联动。

## 配置项

| 配置项 | 说明 | 默认值 |
| :--- | :--- | :--- |
| 默认工作目录 | 命令未单独指定目录时使用的起始路径 | 空（当前用户目录） |
| 执行终端 | 可选 `powershell`、`pwsh`、`cmd` | `powershell` |

## 权限说明

- `shell.launch`：用于按用户保存的命令条目或显式点击触发本地命令执行 / 打开终端。

本插件不联网，不读取剪贴板，也不会在未经触发时自动运行命令。

---

<!-- 本文件由 scripts/render-plugin-docs.mjs 生成，源文件在 plugins/commands/ -->
