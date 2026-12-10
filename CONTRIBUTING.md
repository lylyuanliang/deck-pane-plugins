# 投稿收录

Deck Pane 的插件市场只收录**已经在本仓库 `entries/` 里登记过的 npm 包**。收录意味着：
用户可以在一处搜索、点一下装上，出了安全问题由我们下架（`yanked`）。

## 作者要提供什么

一个 PR，**新增一个文件**：`entries/<包名>.json`（包名里的 `/` 换成 `__`）。
代码不进 PR —— 代码在你自己 npm 包里，这里只是指路牌 + 展示文案。

```json
{
  "name": "@your-scope/your-plugin",
  "npmMaintainer": "your-npm-username",
  "repository": "https://github.com/you/your-repo",
  "title": { "zh": "中文名", "en": "English Name" },
  "description": {
    "zh": "一句话说明它解决什么问题，以句号结尾。",
    "en": "One line about what it does, ending with a period."
  },
  "tags": ["ui", "minimal"],
  "keywords": ["clock", "desktop"],
  "license": "MIT",
  "approvedFrom": "1.0.0",
  "updatePolicy": "auto-patch"
}
```

| 字段 | 谁填 | 规则 |
| :--- | :--- | :--- |
| `name` | 作者 | npm 包名。安装时只用它，索引里不存 tarball 地址 |
| `npmMaintainer` | 作者 | 你的 npm 用户名；CI 会去 registry 比对 `maintainers`，对不上直接拒 |
| `repository` | 作者 | **可读源码**的仓库地址；卡片插件只发打包产物无法人审，没有源码仓库的投稿不收（纯主题包可以例外） |
| `title` / `description` | 作者 | `zh` 与 `en` **都必须填**，单行、不堆形容词。搜索只认这些字段，缺一个就有一半用户搜不到你 |
| `tags` | 作者 | 1~5 个标签，词表内优先（见下方）；不重复、不含空格 |
| `keywords` | 作者 | 2~6 个英文小写词，用于搜索加权 |
| `license` | 作者 | SPDX 标识，如 `MIT` |
| `approvedFrom` | 维护者 | 从哪个版本起审过；低于它的历史版本即使存在于 npm 也不给装 |
| `updatePolicy` | 维护者 | `auto-patch`（默认）/ `auto-minor` / `manual` |

标签词表：`theme` `ui` `usage` `tools` `notify` `docs` `dev` `fun` `dark` `light` `minimal` `chinese` `offline`。词表外的自由词可以提，但会转人工确认。

## 自动检查（CI 直接红叉）

1. 文件名与 `name` 派生出的文件名一致。
2. 包在 registry 存在，且 `maintainers` 包含 `npmMaintainer`。
3. 该版本的 tarball **真的能下载**，解包后根目录有 `manifest.json`。
4. `manifest.json` 通过宿主同一套校验：`apiVersion === "1.0"`、`permissions` 在宿主白名单内、沙箱卡片必须有入口文件。
5. 体积与文件白名单：`node_modules/`、`.env`、`*.pem`、`*.key` 一律拒；单包解压后不超过 20 MB。
6. `title.zh` / `description.zh` 非空且单行。
7. 一个 PR 最多新增 1 条。

## 人工检查（维护者读代码）

1. 描述是否属实——写了几个主题、几个卡片，就得真有这么多；写了命令或 API，就得真存在。
2. 标签是否贴切（贴错不会被打回，我会直接改）。
3. 是否与已有条目重复；重复时保留维护得更好的那个。
4. 源码里是否有混淆代码、凭据外传、异常行为。
5. 卡片插件必须自测过**桌面态与抽屉态**各一遍，卡片能新建、能删除。
6. 样式只用 `--td-*` 设计令牌；不用 `backdrop-blur-xl/2xl`；隐藏状态下停止轮询。

## 投稿之后

- 首次收录需要人审，通常 3 个工作日内给第一个回复。
- 收录后，后续版本**不需要再提 PR**：每日 Action 会按 `updatePolicy` 自动把你发布的新版本追加进索引。
- 触发重新人审的只有四种情况：**大版本（major）**、**新增权限**、**包名或维护者变更**、**`updatePolicy: manual`**。
- 合并不等于立刻搜到：客户端最长 24 小时刷新一次索引，也可以在插件页手动刷新。

## 常见被拒原因

- 只发布了打包产物、没有可读源码仓库。
- 包名刚发布，registry 里还只有一个 `0.0.0-stage` 占位版本（此时 tarball 下不下来）。
- 新版本发布不足 24 小时就被催——我们统一延迟 24 小时才收录，避开"刚发就中招"。
- 插件包内写了 `dependencies`：宿主安装器不解析依赖树，共享代码要自己打进产物。
- 描述里全是营销词，读不出这个插件到底干什么。
