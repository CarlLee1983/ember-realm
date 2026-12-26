# 08: 回燈塔混合視覺、逐層色票、雙向嵌牆石階與望海臺接線

**What to build:** 依工單 02 定案色票接通 7 層混合渲染管線（1F／7F `coastMaps` 海霧露天＋樓梯核牆面、2F–6F `underground` + `silhouetteFloors` 石磚剪影與光井），裝上全部 6 組上／下雙向嵌牆石階，並將 `towerLookout`／遠船點燈回應／地面刻痕完整遷移綁定至 7F `tower-top`。

**Blocked by:** 02, 05

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] `src/render/floors.ts`：`underground` 與 `silhouetteFloors` 加入 `tower-2f`～`tower-6f`（不加 `tower`、`tower-top`）；`floorTheme` 將 `tower-2f`～`tower-6f`、`tower-top` 皆對應回 `'tower'`
- [x] `src/render/watercourse.ts`：`coastMaps` 加入 `'tower-top'`；`aboveSea` 依新格局分別定義 1F `tower` 與 7F `tower-top` 外海深淵與封閉光井範圍
- [x] `src/render/dungeon-terrain.ts`、`src/render/graded-texture.ts`、`src/render/ambient.ts`：補齊 1F／7F 樓梯核 `gatehouse` 牆面繪製、2F–6F 定案遞進色票與 `Grade`，並確認全案**零新增 `public/` 原圖**
- [x] `src/render/stairwell.ts`：`floors` 納入 `tower` 區全部 7 層（確認 1F–6F 上行畫 2×1 `stairwell-up`、2F–7F 下行畫 2×3 `stairwell-down`）
- [x] `src/render/tower.ts`、`src/render/map-layer.ts`、`src/render/map-decor.ts`、`src/render/ambient.ts`：將 `towerLookout`、`beaconLamps`、`replyLights`、`paintOutlook`、`towerSigns`、`paintTowerSigns` 與 `seaMarks` 改綁 `tower-top`（7F 露天高台不加 `boss-arch`），重放 1F 與 7F `landmark`
- [x] 更新並通過 `dungeon-terrain.test.ts`、`brick-scan.test.ts`、`stairwell.test.ts`、`portal-door.test.ts`、`map-decor.test.ts`、`watercourse.test.ts`、`landscape.test.ts`、`ground-pieces.test.ts`（`official/catalog.test.ts` 隨 244 檔全通過）

## Comments

- **2026-12-26**：已完成 7 層混合管線、2F–6F 定案色票、`ground-pieces.ts` 切塊門檻調整（`width + height >= 104` 以涵蓋 `tower-4f`～`tower`），`brick-scan.test.ts` 13/13（`cut: []`）、`stairwell.test.ts` 108/108、`map-decor.test.ts` 38/38、`ground-pieces.test.ts` 50/50、`landscape.test.ts` 5/5 全數通過，零新增 `public/` 原圖。
