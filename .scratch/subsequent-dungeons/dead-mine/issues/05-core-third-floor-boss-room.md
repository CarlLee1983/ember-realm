# 05: 3F 熔核監工層與首領房

**What to build:** 將 `core` 擴建為 72×72 的大熔爐廳迷宮，配置 4 種純深處精銳與象翎獵物偏室，上樓口對角建 8×8 前室、寬 4 長 6 直廊、14×14 監工鍛廳，坐鎮「熄火監工」。外觀先沿用現有石磚，待工單 09 升級。

**Blocked by:** 01

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] `src/data/core-map.ts` 擴建為 72×72，明確填入 `entrance`，與 2F 上下樓口落腳點對齊
- [x] 4 種精銳（`vein-colossus`、`ember-miner`、`lodestone-maw`、`rock-centipede`）單隻或成對分布，留足噬岩巨蜈直線 4 格穿刺與預警空間
- [x] 化身獵物 `ivory-quill`（象翎）獨佔偏室且不擋最短路；同步更新 `src/data/hunts.ts`
- [x] 對角首領區為 8×8 前室 → 寬 4 長 6 直廊 → 14×14 監工鍛廳（中間淨空 10 格寬），三處均無一般怪且附近怪群碰不到；保留 `mine-boss` 重生計時 id
- [x] 新增 `src/core/core.test.ts` 驗證無孤島、純深處、首領最遠且房內淨空足夠躲開半徑 4 的「斷脈震爆」

## Comments
- `src/data/core-map.ts`：72×72、`2,122` 可走格、`0` 孤島；西南上樓口 `(7..8, 60)`（`entrance: { x: 7, y: 62 }`），東北 `8×8` 前室 → 寬 4 長 6 直廊 → `14×14` 監工鍛廳，首領 `snuffed-overseer`（`id: 'mine-boss'`）位於 `{ x: 63, y: 7 }`。
- 共 45 隻純深處精銳（`lodestone-maw` 24、`rock-centipede` 11、`vein-colossus` 6、`ember-miner` 4，`patrolRadius: 1`），`hunt-ivory-quill` 獨佔西北偏室 `(11, 11)`。
- 驗證：`src/core/core.test.ts`（12/12）、`src/core/expedition.test.ts`（16/16）、完整 `pnpm test`（236/236）與 `pnpm run build` 通過。
