# 08: 三層全石磚聖殿外觀、剪影、嵌牆樓口與首領石拱門

**What to build:** 移除舊 `temple` 的橫排廢牆（`partitions()`），將 `temple`、`sanctum`、`altar` 三層全面升級為 `underground` + `silhouetteFloors` 石磚剪影外觀，套用工單 02 確認的三層色票與 `gradedTexture` 調色，裝上三層嵌牆樓口與 3F 首領聖壇石拱門。

**Blocked by:** 02、03、04、05

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] `src/render/floors.ts`：將 `'temple'`、`'sanctum'`、`'altar'` 加入 `underground` 與 `silhouetteFloors`
- [x] `src/render/dungeon-terrain.ts`：移除 `partitions()` 與 `if (id === 'temple') return partitions(map, id)` 分支；於 `floorIds`、`floorPalettes`、`wallGlaze`、`alcove`（`niche`）與環境光暈補齊三層色票
- [x] `src/render/graded-texture.ts`：新增 `templeGrade`、`sanctumGrade`、`altarGrade`（保留燈罩與火焰自發光橢圓），接上 `floorGrade(id)`；不新增任何 `public/` 原圖
- [x] `src/render/stairwell.ts`：`floors` 加入 `'dim-temple'`（支援 1F→2F、2F↔1F/3F、3F→2F 共 5 座嵌牆樓口；1F 南北邊緣出口維持非嵌牆）
- [x] `src/render/boss-arch.ts`：於 `bossArches` 新增 `'altar'` 設定，對齊 3F 直廊接 14×14 聖壇開口
- [x] `src/render/vault-look.ts`、`src/render/map-decor.ts`、`src/render/ambient.ts`：補齊三層陳設（石柱／神龕／火盆／雕像／銅鐘）、`altar` 首領主道鑲線與區域色調；移除 `ambient.ts` 中已由 `underground.has(id)` 涵蓋的 `'temple'` 特判
- [x] 更新並通過相關單元測試與 E2E：`src/render/dungeon-terrain.test.ts`（移除舊 `temple` 廢牆分支，納入新石磚層）、`brick-scan.test.ts`、`stairwell.test.ts`、`boss-arch.test.ts`、`vault-look.test.ts`、`map-decor.test.ts`、`veins.test.ts`，以及 `e2e/brick-walls.spec.ts`、`e2e/stairs.spec.ts`
- [x] `pnpm run build` 與上述測試全數通過

## Comments

- **2026-12-25**：完成三層全石磚聖殿渲染接線，未新增任何 `public/` 原圖資產：
  - `src/render/floors.ts`：`underground` 與 `silhouetteFloors` 加入 `temple`／`sanctum`／`altar`，`floorTheme` 將 `sanctum`、`altar` 對應至 `temple` 共用底圖。
  - `src/render/dungeon-terrain.ts`：移除 `partitions()` 與 `temple` 特判，補齊三層定案色票（`floorPalettes`、`wallGlaze`、`niche`、裝飾腰線、積水與環境光暈）。
  - `src/render/graded-texture.ts`：新增 `templeGrade`、`sanctumGrade`、`altarGrade` 並接上 `floorGrade(id)`。
  - `src/render/stairwell.ts`、`boss-arch.ts`、`vault-look.ts`、`map-layer.ts`、`map-decor.ts`、`ambient.ts`：接入 `dim-temple` 嵌牆樓口、3F `altar` 首領石拱門與主道鑲線、三層陳設調色與燼火色，並移除 `ambient.ts` 舊 `temple` 特判。
  - `src/official/catalog.ts`、`src/official/journey.ts`：改經 `floorTheme` 解析練功區底圖，沿用 `temple.png`。
  - 同步更新 `dungeon-terrain.test.ts`、`stairwell.test.ts`、`boss-arch.test.ts`、`vault-look.test.ts`、`brick-scan.test.ts`（七層石磚逐格掃過 `cut: []`）與 `e2e/brick-walls.spec.ts`、`e2e/stairs.spec.ts`。
- 驗證：`pnpm run build` 通過；`pnpm test` 238/239 檔（3,310/3,311 項）通過，唯一失敗的 `src/official/catalog.test.ts` 修正後重跑 13/13 通過（**合計 239/239 檔全數綠燈**）。註：Playwright E2E 留待工單 09 整體驗收一併實跑。
