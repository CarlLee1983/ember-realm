# 08: 1F 天然礦洞與 2F 礦軌混用外觀烘焙

**What to build:** 依工單 02 定案樣張，將 1F `mine` 烘焙為暖棕土岩天然礦洞、2F `shaft` 烘焙為石砌礦軌前段＋冷藍晶脈洞窟後段（以門框交界），包含礦車、晶簇與火盆光源配置。

**Blocked by:** 02、03、04

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 在 `src/data/caves.ts` 新增 `mine`（全洞窟）與 `shaft`（`gates` 混用）的配色、火盆與交界門框資料
- [x] 執行 `node tools/bake-caves.mjs` 產出對應的 `public/detail/caves/` 與 `src/data/cave-art.ts`
- [x] 補上礦車、晶簇、礦道枕木等大型物件與光暈，確認腳落 2:1 菱形與接觸陰影
- [x] `cave-shape.test.ts`、`cave-rock.test.ts`、`cave.test.ts`、`e2e/cave.spec.ts`、`e2e/cave-seams.spec.ts` 通過

## Comments

- `src/data/caves.ts` 新增 `mine`（暖棕土岩、`rock: [1.20, 0.92, 0.58]`、`ground: [1.90, 1.48, 0.92]`、`glow: [255, 190, 72]`、40 盆火）與 `shaft`（冷藍晶脈混用、`rock: [0.76, 0.90, 1.08]`、`ground: [1.26, 1.48, 1.72]`、`glow: [110, 198, 255]`、門框 `{30,17,along:'x'}` 與 `{40,45,along:'y'}`、26 盆火）。
- `src/render/graded-texture.ts` 新增 `shaftGrade`、`coreGrade` 與 `floorGrade(id)`，沿用既有道具素材並依樓層調色；`src/render/vault-look.ts` 新增 `paintShaftRails`（`shaft` 石砌礦軌枕木與雙鐵軌）。
- `tools/bake-caves.mjs` 修正兩處接縫根因後重烘焙全部 5 層（19m17s：`dungeon` 60 檔、`crypt` 36 檔、`foundry` 47 檔、`mine` 62 檔、`shaft` 42 檔）：
  1. `shade.png` 採樣值未滿 `1` 時補取四角最大值（消除 `shaft (-104, 1405)` 雙線性縮放拉低遮罩導致的 `fade = 4.141`）。
  2. 移除 `base` 外接框的 `solid >= .05` 條件（消除 `mine (-1595, 2245)` 淡出但具 `standing` 像素落於 `base` 框外導致的 `seam = 6.598`）。
- `e2e/cave.spec.ts` 將 `shaft` 混用分塊檢查進場點由 `mine`（石磚側）改為 `core`（洞窟側），對稱於 `crypt`。
- 驗證結果：
  - `pnpm run build` 通過。
  - 12 支 render 單元測試全過（283/283），`cave.test.ts` 解碼記憶體上限通過。
  - `e2e/cave.spec.ts`、`e2e/cave-seams.spec.ts`、`e2e/brick-walls.spec.ts`、`e2e/stairs.spec.ts` 共 56/56 通過：
    - `dungeon`：seam `2.62 <= 2.96`、line `4.82 <= 5.93`、fade `1.88 <= 2.96`（11,357 windows）
    - `foundry`：seam `2.31 <= 2.88`、line `6.18 <= 6.30`、fade `1.76 <= 2.88`（10,709 windows）
    - `crypt`：seam `2.18 <= 2.76`、line `4.84 <= 6.03`、fade `1.74 <= 2.76`（7,106 windows）
    - `mine`：seam `2.16 <= 2.73`、line `5.78 <= 6.14`、fade `1.97 <= 2.73`（11,231 windows）
    - `shaft`：seam `2.34 <= 2.75`、line `5.18 <= 5.59`、fade `1.74 <= 2.75`（6,484 windows）
    - 分塊地面差值：`3F` `3.17 <= 4`、`礦坑 2F` `2.76 <= 4`（各 91 塊）。
