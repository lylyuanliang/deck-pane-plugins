# 官方插件源码

这里的每个子目录都是**一个独立的 npm 包**（根 `package.json` 用 `workspaces` 把它们串起来）。

## 约定

- 一个目录 = 一个包 = 市场上一个独立条目；可以单独发版、单独被别人依赖、单独被下架。
- **包与包之间不允许互相依赖**。宿主安装器只下载一个 tarball，不解析依赖树；共享代码必须各自在构建期打进产物。
- 包内必须包含 `manifest.json`，`id` 一旦发版就不再改（宿主按 `id` 认插件）。
- 更新节奏不同的功能不要塞进同一个包：更新以包为单位。

## 新增

```powershell
npm run new -- --name card-clock --kind card --title "极简时钟"
```

详细步骤见根目录 [README.md](../README.md#新增一个官方插件)。

## 现有插件

| 目录 | npm 包 | 类型 | 版本 |
| :--- | :--- | :--- | :--- |
| `themes-atelier/` | `@deckpane/themes-atelier` | 主题包（4 套主题，无构建） | 1.0.0 |
| `demo-card/` | `@deckpane/demo-card` | 沙箱卡片（Vite 单文件构建，示例可删） | 0.1.0 |
