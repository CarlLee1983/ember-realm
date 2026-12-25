# 04: 2F 深井礦軌環狀迷宮

**What to build:** 將 `shaft` 擴建為 96×96 的環狀迷宮，前段配置 3 種中階淺處怪、後段配置 3 種深處怪與鎏螯獵物死路，下樓口設為找到才標示。外觀先沿用現有石磚，待工單 08 烘焙。

**Blocked by:** 03

**Status:** needs-triage

規格：[spec.md](../spec.md)

- [ ] `src/data/shaft-map.ts` 擴建為 96×96，走道寬 4，截斷任一條走道仍有替代路，死路 10 秒內回岔路，明確填入 `entrance`
- [ ] 前段放 3 種中階淺處（`coal-centipede`、`ore-bloom`、`rail-haunt`），後段放 3 種深處（`blind-driller`、`pyrite-knight`、`shaft-mourner`），嚴守所有深處離入口遠於所有淺處
- [ ] 化身獵物 `gilt-carapace`（鎏螯）獨佔一條死路且不擋最短路；同步更新 `src/data/hunts.ts`
- [ ] 往 3F 的下樓口設 `stairsDown: true`，上下樓口落腳點安全
- [ ] 新增 `src/core/shaft.test.ts` 驗證無孤島、多路線連通、深淺距離排序、獵物可達與下樓口探索
