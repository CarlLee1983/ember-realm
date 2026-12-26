# 01: 回燈塔測試去座標化、上樓口探索／雙向樓梯解耦與遷移接縫

**What to build:** 在不改變現有回燈塔地圖與玩法的前提下，完成三件前置接縫：(1) 替 `Portal`、`stairs-found`、`messages.ts`、`stairwell.ts` 與 `portal-door.ts` 加上選填 `stairsDirection?: 'up' | 'down'` 以解耦探索旗標與樓梯上下方向（TDD 先寫失敗測試）；(2) 在現有 `tower-map.ts` 補上明確 `entrance` 並驗證 `relocateLayout` 對 `relaidTower` 的行為；(3) 解除 `coast-travel.test.ts`、`overland.test.ts`、`watercourse.test.ts`、`e2e/coast.spec.ts` 對舊單層 `tower` 座標的硬編碼耦合。

**Blocked by:** 無（Wave 4 規格核准後可立即開始）

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] TDD：`src/core/map.ts` 的 `Portal` 新增選填 `stairsDirection?: 'up' | 'down'`；`src/core/events.ts` 的 `stairs-found` 新增選填 `direction?: 'up' | 'down'`；`src/core/places.ts` 在 `stairs.stairsDirection` 有值時帶入（缺省省略以保留既有斷言）
- [x] `src/render/messages.ts`：`direction === 'up'` 時輸出 `已找到通往${event.name}的上樓口`，否則維持「下樓口」
- [x] `src/render/stairwell.ts` 與 `src/render/map-layer.ts`：畫面方向優先讀 `stairsDirection`（`up` 畫 2×1 `stairwell-up`、`down` 畫 2×3 `stairwell-down`），與 `stairsDown` 探索旗標脫鉤；改於 `stairwell.ts` 匯出 `portalLeadsDown` 並保留 `portal-door.ts` 原狀以免改動洞窟烘焙指紋；補齊 `stairs.test.ts`、`messages.test.ts`、`stairwell.test.ts` 測試
- [x] 在現有 `src/data/tower-map.ts` 補上明確 `entrance: { x: 11, y: 1 }`，並在 `src/core/save-dungeon-layout.test.ts` 驗證 `relocateLayout(save, world, new Set(['tower']))`（含缺入口拋錯）；本票不啟用 `towerLayoutVersion`
- [x] 解耦 `src/core/coast-travel.test.ts`、`src/core/overland.test.ts`、`src/render/watercourse.test.ts`、`e2e/coast.spec.ts` 中寫死的單層 `tower` 座標（改以地圖切換點、`towerLookout`、首領查詢與 `map.width`／`map.height` 取樣）
- [x] `pnpm run build` 與 `pnpm test` 全數通過

## Notes

- 本票不改動 `tower` 地形、尺寸、生成點、渲染管線或啟用 `towerLayoutVersion`。
- `portal-door.ts` 維持 `HEAD` 原狀（`cave-signature.ts` 雜湊 `portal-door.ts?raw`），`portalLeadsDown` 放於 `stairwell.ts` 供 `map-layer.ts` 使用。

## Comments

- **2026-12-26**：完成工單 01 全部接縫與去座標化（未更動 `tower` 地形、尺寸、生成點或啟用 `towerLayoutVersion`）：
  - `src/core/map.ts` / `events.ts` / `places.ts` / `src/render/messages.ts`：新增選填 `stairsDirection`／`direction`，`direction === 'up'` 時輸出「已找到通往〈樓層名〉的上樓口」。
  - `src/render/stairwell.ts` / `src/render/map-layer.ts`：`stairwells` 優先依 `stairsDirection` 判定 `kind`，新增 `portalLeadsDown` 與探索旗標脫鉤；還原 `portal-door.ts`／`portal-door.test.ts` 保留 5 層洞窟烘焙指紋。
  - `src/data/tower-map.ts` / `src/core/save-dungeon-layout.test.ts`：補上明確 `entrance: { x: 11, y: 1 }` 並驗證 `relocateLayout(save, world, new Set(['tower']))`（含缺入口拋錯）。
  - `src/core/coast-travel.test.ts`、`src/core/overland.test.ts`、`src/render/watercourse.test.ts`、`e2e/coast.spec.ts`：改用 `towerLookout`、`bossSpawns`、`entrance`、`aboveSea` 與 `map.height`。
- 驗證：`pnpm run build` 通過（`tsc --noEmit && vite build`）；`pnpm test` **241/241 檔案、3358/3358 測試全數通過**（174.50s，含 `cave-shape.test.ts` 5/5 通過）。
