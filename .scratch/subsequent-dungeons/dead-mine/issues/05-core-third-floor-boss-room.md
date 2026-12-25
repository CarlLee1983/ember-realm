# 05: 3F 熔核監工層與首領房

**What to build:** 將 `core` 擴建為 72×72 的大熔爐廳迷宮，配置 4 種純深處精銳與象翎獵物偏室，上樓口對角建 8×8 前室、寬 4 長 6 直廊、14×14 監工鍛廳，坐鎮「熄火監工」。外觀先沿用現有石磚，待工單 09 升級。

**Blocked by:** 01

**Status:** needs-triage

規格：[spec.md](../spec.md)

- [ ] `src/data/core-map.ts` 擴建為 72×72，明確填入 `entrance`，與 2F 上下樓口落腳點對齊
- [ ] 4 種精銳（`vein-colossus`、`ember-miner`、`lodestone-maw`、`rock-centipede`）單隻或成對分布，留足噬岩巨蜈直線 4 格穿刺與預警空間
- [ ] 化身獵物 `ivory-quill`（象翎）獨佔偏室且不擋最短路；同步更新 `src/data/hunts.ts`
- [ ] 對角首領區為 8×8 前室 → 寬 4 長 6 直廊 → 14×14 監工鍛廳（中間淨空 10 格寬），三處均無一般怪且附近怪群碰不到；保留 `mine-boss` 重生計時 id
- [ ] 新增 `src/core/core.test.ts` 驗證無孤島、純深處、首領最遠且房內淨空足夠躲開半徑 4 的「斷脈震爆」
