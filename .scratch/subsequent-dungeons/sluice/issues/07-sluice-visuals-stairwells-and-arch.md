# 07: 逆潮水道 1F 水閘屋石階與 2F 深閘閥室渲染接線

**What to build:** 依工單 02 定案色票將 `cistern` 納入 `underground`、`silhouetteFloors` 與 `gradedTexture`，重放 1F `sluice` 的 `channelInlays`／`landmark` 並開放水閘屋 `hasMasonry`，裝上兩層嵌牆樓口與 2F 首領閥廳石拱門。

**Blocked by:** 02, 03, 04

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] `src/render/floors.ts`：`underground`／`silhouetteFloors` 加入 `'cistern'`，`floorTheme('cistern') = 'sluice'`（確認官網 `catalog.ts`／`journey.ts` 對應正確）
- [x] `src/render/map-decor.ts`：`hasMasonry` 支援 `'sluice'` `'building'`；重放 `channelInlays('sluice')`、`landmark('sluice')`；新增 `channelInlays('cistern')` 繪製室內銅邊暗水溝
- [x] `src/render/dungeon-terrain.ts`、`src/render/graded-texture.ts`、`src/render/vault-look.ts`、`src/render/ambient.ts`：補齊 `'cistern'` 定案色票與 `cisternGrade`（不新增任何 `public/` 原圖）
- [x] `src/render/stairwell.ts`：`floors` 加入 `'sluice'` 區兩層；`src/render/boss-arch.ts`、`src/render/map-layer.ts` 接入 `'cistern'` 石拱門與首領主道鑲線
- [x] 更新並通過 `dungeon-terrain.test.ts`、`brick-scan.test.ts`、`stairwell.test.ts`、`boss-arch.test.ts`、`vault-look.test.ts`、`map-decor.test.ts`、`portal-door.test.ts`、`watercourse.test.ts`、`official/catalog.test.ts`

## Comments

- **2026-12-25**：完成兩層渲染接線（未新增任何 `public/` 原圖）。修正兩處邊界：`stairwell.ts` 僅將實牆 `building`（或 `underground` 地圖外緣 `undefined`）視為門洞背牆，避免 1F `sluice` 北側海面出口誤變嵌牆樓口；`ground-pieces.ts` 切塊門檻由 `72` 降至 `64` 以涵蓋 `cistern`（`64×64`）與 `sluice`（`80×80`）。`stairwell.test.ts`（70/70）、`brick-scan.test.ts`（`cistern: 1890, cut: []`）、`ground-pieces.test.ts`、`map-decor.test.ts`、`boss-arch.test.ts`、`vault-look.test.ts` 全數通過。
