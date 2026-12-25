# 08: 1F 天然礦洞與 2F 礦軌混用外觀烘焙

**What to build:** 依工單 02 定案樣張，將 1F `mine` 烘焙為暖棕土岩天然礦洞、2F `shaft` 烘焙為石砌礦軌前段＋冷藍晶脈洞窟後段（以門框交界），包含礦車、晶簇與火盆光源配置。

**Blocked by:** 02、03、04

**Status:** needs-triage

規格：[spec.md](../spec.md)

- [ ] 在 `src/data/caves.ts` 新增 `mine`（全洞窟）與 `shaft`（`gates` 混用）的配色、火盆與交界門框資料
- [ ] 執行 `node tools/bake-caves.mjs` 產出對應的 `public/detail/caves/` 與 `src/data/cave-art.ts`
- [ ] 補上礦車、晶簇、礦道枕木等大型物件與光暈，確認腳落 2:1 菱形與接觸陰影
- [ ] `cave-shape.test.ts`、`cave-rock.test.ts`、`cave.test.ts`、`e2e/cave.spec.ts`、`e2e/cave-seams.spec.ts` 通過
