# 05: 回燈塔 7F 頂台（`tower-top`）、望海臺與全塔連通／跑屍驗證

**What to build:** 實作 7F `tower-top`（`40×40` 露天頂台、0 隻一般怪、≥ 10×10 淨空首領高台坐鎮 `last-watchman`、安全外環直達 `towerLookout` 望海臺），驗證 `port → 7F` 跑屍時間 `<= 3.5 min`，並同步更新 `zones-content.test.ts` 等全量核心內容測試。

**Blocked by:** 04

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 新增 `src/data/tower-top-map.ts`（7F `40×40`）：北側 4 格寬石砌樓梯間（`#`）嵌 2×3 `stairsDirection: 'down'` 返 `tower-6f`，設明確 `entrance`；中央露天高台淨空至少 `10×10` 格（無阻擋物、無一般怪，足夠閃避半徑 3「熄光」），坐鎮 `last-watchman`（`tower-boss` id 不變）；**0 隻一般怪**
- [x] 設計外環安全繞行路線通往南側 `towerLookout`（由 `tower-top-map.ts` 匯出），全程距首領 `chebyshev > 10`、零主動怪驚動
- [x] 註冊 `tower-top` 至 `src/data/world.ts` 與 `src/data/zones.ts`（`tower.maps` 共 7 層）；確認 `src/data/monsters-coast.ts` 的 `old-lens` 掉落未更動
- [x] 調整 `src/core/zones-content.test.ts` 首領距離檢查：單層區或有一般怪的頂層維持 `regular.length > 0 && dist(boss) > dist(regular)`；多層區的純首領頂層改斷言同區其他樓層含一般怪
- [x] 新增 `src/core/tower-top.test.ts`（淨空 10×10、外環 `chebyshev > 10` 到望海臺、`port → 7F tower-top` 步行時間 `<= 3.5 min`、1F→7F 爬樓約 1.8–2.5 min、全 7 層上樓口與落腳點契約）
- [x] 更新並通過 `wildlife-content.test.ts`、`expedition.test.ts`、`overland.test.ts`、`overland-travel.test.ts`、`coast-travel.test.ts`、`town.test.ts`（總圖數 24→30）、`quests-content.test.ts`、`content.test.ts`

## Comments

- **2026-12-26**：已完成 7F `tower-top`（40×40、13×12 露天高台、0 一般怪、東西外環 `chebyshev > 10`、`port → 7F` 8dir 1.94 分鐘），同步更新 `zones-content.test.ts`、`hunts.test.ts`、`atlas-region.ts/.test.ts` 等全量核心測試通過。
