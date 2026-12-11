# 发布与索引流程

索引（`index/index.json`）是市场客户端唯一的数据源，由 CI 生成，不手工编辑。

## 触发方式

| 触发 | 什么时候跑 | 用途 |
| :--- | :--- | :--- |
| `push` 标签 `v*` | 你打完 tag 推送 | **发布索引的显式信号**：由 `index-release.yml` 收到，再以 `--ref main` 派发下面的流程 |
| 每日 cron（03:17 UTC / 北京 11:17） | 每天一次 | 兜底：第三方作者发新版、或你忘了打 tag |
| `workflow_dispatch` | 手动点 Run workflow | 补跑一次（比如上次跑挂了） |

**普通 push 到 main 不会部署**。原因：索引内容 = 仓库里的 entries + npm 上的当前状态，
合并 PR 时新包往往还没发布，那一跑会跳过该插件，对外就是一份缺项的索引。

## 标准发布流程

```text
① 发布 npm 包            npm run publish:changed -- --yes      （或 npm publish -w <包>）
② 合并 entry / 推送提交   git push origin main
③ 打 tag 并推送           git tag v1.0.1 && git push origin v1.0.1
④ 等 1~2 分钟            Actions「生成并发布索引」跑完，线上索引随即更新
```

## 版本号规则（与 deck-pane 一致）

- 正式发布用 **`vX.Y.Z` 三段语义化**，与本仓库 `version.json`（以及根 `package.json`）的 `version` 保持一致。
- 递增判断：**MAJOR** = 索引格式或 entry 契约破坏性变更；**MINOR** = 新增插件/新增索引字段等能力扩展；**PATCH** = 只修元数据、描述、图标这类内容更新。
- 每日 cron 自动重建索引**不需要**打 tag，也不会改版本号：版本号代表"收录与契约"的里程碑，不是每次内容变化的计数。
- tag 用 annotated（`git tag -a v1.0.0 -m "..."`），便于回溯发布说明。

## 为什么 tag 不直接部署

Pages 只允许**默认分支的 workflow run** 部署。实测用 tag 触发时：
build 任务（重建索引 → 提交 → 打包）全绿，但 `deploy` 任务**一个 step 都没跑就已 failure**——环境在 job 级别拒绝。

所以 tag 只当信号：`index-release.yml` 收到 tag 后用 `gh workflow run index-generate.yml --ref main`
重新派发，真正的部署发生在 main 上。

## 为什么不是任何 push 都部署

- 合并 PR 时新包通常还没发布：那一跑会 `跳过 <包名>`，job 仍是绿的，线上索引缺这一项。
- 现在「跳过」会输出成 GitHub 注释（`::warning title=条目被跳过::`），不再埋在日志里。
- 忘了打 tag 也不会永久遗漏：entries 已在 main、包已发布，次日 cron 会自动收进去，最慢约 24 小时。

## 两个容易踩的点

1. **tag 必须打在包含该 entry 的提交上**。打在旧提交上，那一跑生成的索引里没有新插件（次日 cron 会补）。
2. **PR 阶段就会联网校验**：`entry-check` 会真的下载 tarball、核对 maintainers 与 integrity。
   包还没发布时 PR 会红——所以**先发布、再开/合并 PR** 是最省事的顺序。

## 校验命令

```powershell
node scripts/check-entries.mjs                       # 离线：entry 格式、manifest 合法性
node scripts/check-entries.mjs --network             # 联网：maintainers / tarball / integrity
node scripts/check-entries.mjs --network --allow-unpublished   # 允许"还没发布"的待发布状态
node scripts/generate-index.mjs                      # 本地重建索引（等同 CI 那一步）
```
