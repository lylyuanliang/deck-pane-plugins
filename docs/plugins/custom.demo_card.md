# 演示卡片（`custom.demo_card`）

> 最小可用示例：演示 sandbox 卡片、主题令牌与 storage 持久化。

| 项 | 值 |
| :--- | :--- |
| 插件 id | `custom.demo_card` |
| 版本 | 0.2.2 |
| npm 包 | [`@deckpane/demo-card`](https://www.npmjs.com/package/@deckpane/demo-card/v/0.2.2) |
| 作者 | Deck Pane |
| 标签 | dev、ui |
| 权限 | `bus.publish`、`bus.subscribe` |
| 能力 | 卡片 ×1 |

## 三种安装方式

### 1. 插件市场安装（推荐）

Deck Pane → 设置 → 插件管理 → 发现 → 搜索本插件名 → 点「安装」。

这条路会校验 sha512、处理权限确认，并在有新版本时提醒你（不会自动安装）。

### 2. npm 安装

```powershell
npm install @deckpane/demo-card@0.2.2
```

拉下来的是包内容（`manifest.json` / `dist/` / `icon.png`），把它整个放到用户插件目录即可：

```text
<应用安装目录>\plugins\custom.demo_card\
```

### 3. 手动安装（下载 tgz）

- 下载：[deckpane-demo-card-0.2.2.tgz](https://github.com/lylyuanliang/deck-pane-plugins/releases/latest/download/deckpane-demo-card-0.2.2.tgz)
- 校验：见 [Release 页面](https://github.com/lylyuanliang/deck-pane-plugins/releases/latest) 的 `SHA256SUMS.txt`

1. 解压 tgz，得到 `manifest.json` 所在目录
2. 整个目录放到 `<应用安装目录>\plugins\custom.demo_card\`
3. 应用 → 设置 → 插件管理 → 热重载插件

## 卡片

| 卡片类型 | 标题 | 默认尺寸 | 渲染 |
| :--- | :--- | :--- | :--- |
| `demo-card` | 演示卡片 | 304×288 | 沙箱 iframe |

### 可配置项

_这个插件没有可配置项。_

## 插件说明（包内 DETAIL.md）

# 演示卡片 / Demo Card

Deck Pane 沙箱插件开发者的最小可用样板：完整演示沙箱卡片渲染、主题令牌自适应以及卡片消息总线（`busContract`）接入方式。

## 它做什么

- **沙箱与主题令牌演示**：展示插件如何在跨源 `iframe` 中通过 `window.tdHostBridge.ready()` 读取运行模式与配置，并跟随宿主 `--td-*` 主题变量自动换肤。
- **消息总线（`busContract`）样板**：内置 `demo.ping`（查询当前模式与文案）、`demo.set_note`（外部指令更新卡片文案）以及 `demo.note_changed`（文案变更事件广播）三个标准接口。
- **交互事件回传**：点击卡片内的「点一下」按钮即可触发一次 `bus.publish` 事件广播，方便在 AI 助手或总线调试面板中直接联调。

## 权限说明

- `bus.subscribe`：接收宿主转发至本卡片的 `bus:call` 查询与指令（如 `demo.ping`、`demo.set_note`）。
- `bus.publish`：向卡片消息总线广播 `demo.note_changed` 事件。

本插件**不联网、不读取本地文件、不访问剪贴板或保险箱**。

## 安装与卸载

在「设置 → 插件 → 发现」中搜索「演示卡片」安装；卸载在「设置 → 插件管理」中进行，不会影响其他卡片与布局。

---

<!-- 本文件由 scripts/render-plugin-docs.mjs 生成，源文件在 plugins/demo-card/ -->
