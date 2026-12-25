# 03: 1F 熄火礦坑主路加礦洞迷宮

**What to build:** 將 `mine` 擴建為 96×96 的南北主路＋環狀礦洞迷宮，擺入 6 種表層淺處怪群與 3 隻化身獵物（璃螳、暮狸、骷髏弓手）獨立死路，下樓口設為找到才標示。外觀先沿用現有石磚，待工單 08 烘焙。

**Blocked by:** 01

**Status:** needs-triage

規格：[spec.md](../spec.md)

- [ ] `src/data/mine-map.ts` 擴建為 96×96，走道寬 4、主路寬 6 鋪 2 格路面，明確填入 `entrance`
- [ ] 南北兩端外部接點保留在地圖邊緣，並同步更新 `wastes` 與 `keep` 的落腳點（不動戶外地形）
- [ ] 6 種淺處怪（`mine-worm`、`glare-bat`、`quartz-mole`、`canary-ghost`、`brine-newt`、`pit-weaver`）成群分布，主路全程與樓梯口落腳點不被主動怪看到，怪群互不牽連
- [ ] 3 隻化身獵物（`glass-mantis`、`shade-civet`、`bone-archer`）各佔一條死路且不擋最短路；同步確認 `src/data/hunts.ts` 的座標與 `shallow` 分類
- [ ] 往 2F 的下樓口設 `stairsDown: true`
- [ ] 新增 `src/core/mine.test.ts` 驗證無孤島、主路安全、怪群隔離、獵物可達與下樓口探索
