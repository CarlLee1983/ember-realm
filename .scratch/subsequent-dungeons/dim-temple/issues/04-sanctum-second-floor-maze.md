# 04: 2F 暗燭迴廊（環狀迴廊、深淺分層與禮拜堂死路）

**What to build:** 將 `sanctum` 建造成 96×96 的環狀迴廊＋左右翼禮拜堂，前段配置 2 種淺處怪與赤羽神射死路、後段配置 4 種深處怪與 2 隻深處獵物死路，並設往 3F `altar` 的 2×3 嵌牆下樓口。

**Blocked by:** 03

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] `src/data/sanctum-map.ts` 擴建為 96×96（若工單 03 尚未註冊於 `src/data/world.ts` 與 `src/data/zones.ts`，於此補齊），一般走道寬 4、至少兩條獨立路線（截斷任一走道仍到得了下樓口）、死路 10 秒內回岔路，明確填入 `entrance`
- [x] 對齊 1F `temple → sanctum` 切換點與落腳點，確保上樓落腳點位於主動怪視野與巡邏之外
- [x] 前段放 2 種淺處怪（`choir-skull`、`marble-hound`），後段放 4 種深處怪（`shroud-dancer`、`relic-thief`、`bell-titan`、`eclipse-scribe`），嚴守所有深處離入口的 4 方向步數大於所有淺處
- [x] 3 隻化身獵物各自獨佔禮拜堂／暗室死路且不擋最短路：前段 `ember-marksman`（`shallow`）、後段 `saffron-tiger`（`deep`）與 `sun-plume`（`deep`）；同步更新 `src/data/hunts.ts`
- [x] 深處設置往 `altar` 的 2×3 靠北牆下樓口（`stairsDown: true`）；同工單 03 作法，可先放最小 `altar-map.ts` 存根讓 `world-check` 與 `sanctum.test.ts` 全綠（工單 05 再擴建正式 72×72）
- [x] 新增 `src/core/sanctum.test.ts`，驗證無孤島、多路線連通、死路 ≤ 10s、深淺距離排序（含 3 隻獵物）、下樓口探索，以及 **上樓 `arrival`（從 `altar` 上來）在 `avoidPortals: false` 下往 `temple` 的最短路不會踩回 `sanctum → altar` 下樓口**
- [x] `pnpm run build` 與 `pnpm test` 通過

## Pitfalls

- Wave 1 在 `core → shaft` 曾出現 `arrival` 斜步踩回 `shaft → core` 下樓口造成機器人無限傳送逾時；務必在 `sanctum.test.ts` 留下明確迴歸斷言。

## Comments

- **2026-12-25**：完成 2F `src/data/sanctum-map.ts`（96×96）並註冊於 `world.ts`／`zones.ts`：
  - 可走格 `2,951`、無孤島；東北上樓口 `(84..85, 7)`（`entrance: { x: 84, y: 9 }`）；西南 2×3 下樓口 `(12..13, 80..82)`（`stairsDown: true`、`altar` 回程 `arrival: { x: 13, y: 83 }`）；上樓口→下樓口 `136` 步。
  - 兩條寬 4 直走道交界（西北 `(48, 29)`、東側 `(79, 44)`），單封任一條仍可達下樓口；已加上 `avoidPortals: false` 返程防踩回下樓口迴歸斷言。
  - 57 隻一般怪（前段淺處 18 隻 `choir-skull`／`marble-hound`、後段深處 39 隻 `shroud-dancer`／`relic-thief`／`bell-titan`／`eclipse-scribe`）；嚴守 4 方向 BFS 距離 `max_shallow = 48 < min_deep = 49`（含 3 隻獵物）。
  - 3 隻化身獵物死路（回岔路均 ≤ 4.32 s）：`ember-marksman` `(44, 12)`（`shallow`）、`saffron-tiger` `(33, 10)`（`deep`）、`sun-plume` `(82, 87)`（`deep`）。
- 驗證：`pnpm run build`、`src/core/sanctum.test.ts` 與 `src/core/wildlife-content.test.ts` 全數通過。
