## 这次提交做了什么

<!-- 一句话说明 -->

## 如果是新增插件收录

- [ ] 已发布到 npm，且 `registry.npmjs.org/<包名>` 的 `dist-tags.latest` 是我刚发的版本
- [ ] `dist.tarball` 真的能下载（不是 `0.0.0-stage` 占位版本）
- [ ] `entries/<包名>.json` 文件名与包名一致（`/` 写成 `__`）
- [ ] `npmMaintainer` 是我的 npm 用户名，且我在该包的 maintainers 里
- [ ] `title` / `description` 的 `zh` 与 `en` 都填了，单行
- [ ] 包内有 `manifest.json`、`icon.png`、`DETAIL.md`，且 `manifest.permissions` 只声明真正需要的
- [ ] 卡片插件已自测：桌面态 + 抽屉态，能新建、能删除、隐藏时不轮询

## 如果是修改已有条目

- [ ] 只改了我自己的那一条
- [ ] 没有手工编辑 `index/index.json`（它由 Action 生成）

## 本地自查

```powershell
node scripts/check-entries.mjs --network
```
