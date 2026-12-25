# 04: 2F 深井礦軌環狀迷宮

**What to build:** 將 `shaft` 擴建為 96×96 的環狀迷宮，前段配置 3 種中階淺處怪、後段配置 3 種深處怪與鎏螯獵物死路，下樓口設為找到才標示。外觀先沿用現有石磚，待工單 08 烘焙。

**Blocked by:** 03

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] `src/data/shaft-map.ts` 擴建為 96×96，走道寬 4，截斷任一條走道仍有替代路，死路 10 秒內回岔路，明確填入 `entrance`
- [x] 前段放 3 種中階淺處（`coal-centipede`、`ore-bloom`、`rail-haunt`），後段放 3 種深處（`blind-driller`、`pyrite-knight`、`shaft-mourner`），嚴守所有深處離入口遠於所有淺處
- [x] 化身獵物 `gilt-carapace`（鎏螯）獨佔一條死路且不擋最短路；同步更新 `src/data/hunts.ts`
- [x] 往 3F 的下樓口設 `stairsDown: true`，上下樓口落腳點安全
- [x] 新增 `src/core/shaft.test.ts` 驗證無孤島、多路線連通、深淺距離排序、獵物可達與下樓口探索

## Comments
- `src/data/shaft-map.ts`：96×96、`3,441` 可走格、`0` 孤島；東北上樓口 `(84..85, 7)`（`entrance: { x: 84, y: 9 }`），西南 2×3 下樓口 `(12..13, 80..82)`（`arrival: { x: 7, y: 62 }`、`stairsDown: true`），下樓口大廳 3×3 `%` 地標位於 `(17..19, 82..84)`。
- 修正 4 方向 BFS 淺／深距離排序，移除 4 隻過遠淺處怪與 2 隻過近深處怪，共 63 隻一般怪（淺處 23：`rail-haunt` 8、`coal-centipede` 8、`ore-bloom` 7，最大距離 53；深處 40：`blind-driller` 15、`pyrite-knight` 13、`shaft-mourner` 12，最小距離 75），`hunt-gilt-carapace` 獨佔死路 `(48, 4)`。
- 驗證：`src/core/shaft.test.ts`（12/12）、`src/core/expedition.test.ts`（16/16）、完整 `pnpm test`（236/236）與 `pnpm run build` 通過。
