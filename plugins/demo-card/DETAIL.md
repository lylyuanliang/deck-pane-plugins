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
