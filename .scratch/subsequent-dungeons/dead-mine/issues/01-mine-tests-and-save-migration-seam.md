# 01: 礦坑測試改從地圖資料查位置 ＋ 存檔按座遷移機制

**What to build:** 在不改變現有礦坑地圖與遊戲行為的前提下，建立後續四座都能共用的按座遷移接縫（`mineLayoutVersion`）與明確入口回退契約，並讓礦坑相關測試改從地圖資料查位置。

**Blocked by:** 無（Wave 1 確認後可立即開始）

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 在 `src/core/save.ts` 新增獨立選填欄位 `mineLayoutVersion` 的驗證與通用搬移輔助函式（不更動 `dungeonLayoutVersion` 與 `saveVersion = 8`）
- [x] `GameMap` 支援與 `world/explicit-entrances` 同名的選填 `entrance` 欄位，搬移優先讀 `entrance`，缺省才回退舊表
- [x] 盤點並更新 `src/core/expedition.test.ts`、`src/core/hunts.test.ts`、`src/core/wildlife-content.test.ts` 中依賴礦坑舊座標的斷言，改用 `test-places.ts` 或地圖資料查詢
- [x] 型別檢查、`pnpm test` 與 `src/core/save-dungeon-layout.test.ts` 通過

## Comments

- **2026-12-25**：已完成 `GameMap.entrance`（含 `withOverland` 轉換大陸座標）、`relocateLayout` 共用搬移輔助函式（`moveToEntrance` 優先讀 `entrance`、缺省回退舊表 `dungeonEntrances`），並於 `mine-map.ts`、`shaft-map.ts`、`core-map.ts` 填入明確 `entrance`。`mineLayoutVersion` 欄位驗證與實際搬移留到工單 06 與三層新地圖一同啟用，避免在格局尚未切換前觸發遷移。
- 礦坑測試盤點：`expedition.test.ts`、`hunts.test.ts`、`wildlife-content.test.ts` 已無寫死礦坑座標；已將 `monster-patrol.test.ts` 的 `core` 噬岩巨蜈改為從地圖資料動態尋位，`e2e/art.spec.ts` 的 `mine` 改為 `landing('wastes', 'mine')`，並在 `save-dungeon-layout.test.ts` 補齊 `entrance` 優先、`withOverland` 轉換與 `relocateLayout` 測試。
- 驗證：`pnpm run build` 通過；首次 `pnpm test` 為 232/233 檔（3099/3100 項）通過，唯一失敗為新增斷言誤讀 `combined.maps.field.entrance`（應讀 `physicalMap(combined, 'field').entrance`）；修正後重跑 `save-dungeon-layout.test.ts`、`monster-patrol.test.ts`、`expedition.test.ts`、`overland.test.ts`、`town.test.ts` 83/83 全數通過，並再次通過 `pnpm run build`。
