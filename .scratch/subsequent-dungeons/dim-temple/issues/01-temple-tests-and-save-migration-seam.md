# 01: 聖殿測試去座標化 ＋ 明確入口與遷移接縫確認

**What to build:** 在不改變現有聖殿地圖與遊戲行為的前提下，盤點並解除相關測試對舊 `temple` 座標／廢牆假設的耦合，替現有 `temple-map.ts` 補上明確 `entrance`，並確認 `relocateLayout` 與既有 `migrateTempleExit` 的交互邊界（`templeLayoutVersion` 留待工單 06 隨新格局啟用）。

**Blocked by:** 無（Wave 2 規劃確認後可立即開始）

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 盤點並解耦 `temple` 相關測試中的硬編碼座標與舊假設（`src/core/expedition.test.ts`、`src/core/hunts.test.ts`、`src/core/wildlife-content.test.ts`、`src/render/map-decor.test.ts`、`src/render/dungeon-terrain.test.ts`、`src/render/stairwell.test.ts`、`src/render/landscape-layout.test.ts`、`src/render/veins.test.ts`）
- [x] 在現有 `src/data/temple-map.ts` 補上明確 `entrance`（與北端入口一致）
- [x] 確認 `src/core/save.ts` 的 `relocateLayout` 可直接承接 `relaidTemple`，並於本票或註解記錄與 `migrateTempleExit`（`experienceCurveVersion === undefined`）的先後順序（暫不啟用 `templeLayoutVersion`）
- [x] 型別檢查（`pnpm run build`）、`pnpm test` 通過

## Notes

- 本票不改動 `temple` 地形、尺寸、`src/render/dungeon-terrain.ts` 的 `partitions()` 或存檔遷移行為；所有視覺與版面切換分別留在工單 03–06 與 08。
- 若發現 `e2e/` 有硬編碼 `temple` 座標（如 `e2e/art.spec.ts`），一併改用 `test-places.ts` 或 `landing()`。

## Comments

- **2026-12-25**：完成聖殿測試去座標化與遷移接縫準備（未更動地形、`partitions()` 或啟用 `templeLayoutVersion`）：
  - `src/data/temple-map.ts`：補上明確 `entrance: { x: 11, y: 1 }`。
  - `src/core/save.ts`：於 `migrateTempleExit` 上方加註工單 06 啟用 `templeLayoutVersion` 後的執行順序（須晚於 `migrateTempleExit`）。
  - `src/core/monster-patrol.test.ts`：將 `fallen-gargoyle` 測試移出硬編碼 `it.each`，改由 `trainingZones` 查所在圖並以 `clearLineSpot(map, 'fallen-gargoyle', 2)` 動態尋位。
  - `src/core/balance-bot.test.ts`：新增 `templePriestSpot()` 動態挑選最開闊的 `ash-priest` 站位，並將 `temple` 進場座標改用 `landing('canyon', 'temple')`。
  - `src/core/save-dungeon-layout.test.ts`：補齊 `physicalMap(combined, 'temple').entrance` 與 `relocateLayout` 對 `temple`（含缺入口拋錯）的驗證。
  - `e2e/art.spec.ts`、`e2e/coast.spec.ts`：改用 `landing()` 與 `gateTo()` 取代硬編碼座標（`hearth-ring.test.ts`、`overland-travel.test.ts`、`e2e/world.spec.ts` 的 `migrateTempleExit` 驗證與舊 render 測試保留至工單 06／08）。
- 驗證：`pnpm run build`（`tsc --noEmit && vite build`）通過；`pnpm test` **236/236 檔、3,222/3,222 項全數通過**。
