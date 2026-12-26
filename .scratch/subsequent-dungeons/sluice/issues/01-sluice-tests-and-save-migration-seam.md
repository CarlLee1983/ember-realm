# 01: 逆潮水道測試去座標化 ＋ 明確入口與遷移接縫確認

**What to build:** 在不改變現有逆潮水道地圖與遊戲行為的前提下，解除相關測試對舊 `sluice` 座標的硬編碼耦合，替現有 `sluice-map.ts` 補上明確 `entrance`，並確認 `relocateLayout` 可直接承接 `relaidSluice`（`sluiceLayoutVersion` 留待工單 05 隨新格局啟用）。

**Blocked by:** 無（Wave 3 規劃確認後可立即開始）

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 在現有 `src/data/sluice-map.ts` 補上明確 `entrance: { x: 23, y: 1 }`
- [x] 在 `src/core/save-dungeon-layout.test.ts` 驗證 `withOverland` 下 `sluice.entrance` 與 `relocateLayout(save, world, new Set(['sluice']))`（含缺入口拋錯）
- [x] 解耦 `src/core/coast-travel.test.ts` 的 `dock ↔ sluice` 入口與 `sluice` 死亡分級座標（舊三條 `sluice` 路徑留待工單 03 隨 80×80 新格局替換）
- [x] 解耦 `src/render/watercourse.test.ts` 的外海取樣座標改用 `map.width`／`map.height`
- [x] 解耦 `e2e/coast.spec.ts` 的 `dock ↔ sluice`、`valve-colossus` 與 `sluice ↔ tower` 硬編碼座標，使其能跨樓層查首領與入口
- [x] `pnpm run build` 與 `pnpm test` 全數通過

## Notes

- 本票不改動 `sluice` 地形、尺寸、生成點、切換點、渲染管線或啟用 `sluiceLayoutVersion`；版面與視覺切換分別留在工單 03–05 與 07。

## Comments

- **2026-12-25**：完成逆潮水道測試去座標化與遷移接縫準備（未更動地形、尺寸、生成點或啟用 `sluiceLayoutVersion`）：
  - `src/data/sluice-map.ts`：補上明確 `entrance: { x: 23, y: 1 }`。
  - `src/core/save-dungeon-layout.test.ts`：補齊 `physicalMap(combined, 'sluice').entrance` 與 `relocateLayout` 對 `sluice`（含缺入口拋錯）的驗證。
  - `src/core/coast-travel.test.ts`：`dock ↔ sluice` 改從 `world.maps` 切換點動態配對；`sluice` 死亡分級座標改由 `beside(world.maps.sluice, spawnOf('sluice', 'whistle-conch'))` 取得（舊三條 `西渠`/`東渠`/`東側外環` 路徑留待工單 03 隨 80×80 新格局替換）。
  - `src/render/watercourse.test.ts`：外海取樣座標改用 `map.width + 10` 與 `map.height + 4`。
  - `e2e/coast.spec.ts`：`dock ↔ sluice`、`valve-colossus`（依 `trainingZones` 所在圖與 `beside` 動態定位）與 `sluice ↔ tower` 皆改用 `world`／`gateTo`／`spawnOf`／`beside`。
- 驗證：`pnpm run build`（`tsc --noEmit && vite build`）通過；`pnpm test` **239/239 檔、3,312/3,312 項全數通過**。
