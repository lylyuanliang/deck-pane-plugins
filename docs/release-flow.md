# 发布与索引流程

索引（`index/index.json`）是市场客户端唯一的数据源，由 CI 生成，不手工编辑。

## 触发方式

| 触发 | 什么时候跑 | 用途 |
| :--- | :--- | :--- |
| `push` 标签 `index-v*` | 你打完 tag 推送 | **发布索引的显式信号**：包发完了、entry 也合了，这时才对外更新 |
| 每日 cron（03:17 UTC / 北京 11:17） | 每天一次 | 兜底：第三方作者发新版、或你忘了打 tag |
| `workflow_dispatch` | 手动点 Run workflow | 补跑一次（比如上次跑挂了） |

**普通 push 到 main 不会部署**。原因：索引内容 = 仓库里的 entries + npm 上的当前状态，
合并 PR 时新包往往还没发布，那一跑会跳过该插件，对外就是一份缺项的索引。

## 标准发布流程

```text
① 发布 npm 包            npm run publish:changed -- --yes      （或 npm publish -w <包>）
② 合并 entry / 推送提交   git push origin main
③ 打 tag 并推送           git tag index-20261211 && git push origin index-20261211
④ 等 1~2 分钟            Actions「生成并发布索引」跑完，线上索引随即更新
```

tag 名只需匹配 `index-v*`，建议用日期便于回溯。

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
