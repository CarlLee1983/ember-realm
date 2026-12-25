# 09: 3F 熔核石磚、剪影、首領拱門與三層嵌牆樓口

**What to build:** 將 3F `core` 升級為玄武岩石磚＋青銅爐線＋牆後剪影外觀並掛上首領房石拱門，同時為三層裝上嵌進斜牆的上下樓口。

**Blocked by:** 02、03、04、05

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] `src/render/floors.ts` 的 `silhouetteFloors` 加入 `'core'`（與 `shaft` 石磚區連動）
- [x] 3F 首領鍛廳入口裝上石拱門（複用 `src/render/boss-arch.ts` 或熔核配色變體）
- [x] 1F、2F、3F 上下樓口改用嵌牆石階與拱門（複用 `src/render/stairwell.ts` 與 `src/data/stairwell-art.ts`）
- [x] `brick-scan.test.ts`、`stairwell.test.ts`、`boss-arch.test.ts` 與相關 E2E 通過

## Comments

- `src/render/floors.ts` 的 `silhouetteFloors` 已加入 `'shaft'` 與 `'core'`，牆後角色與掉落物改繪剪影且不淡出牆體、不擋點擊。
- `src/render/boss-arch.ts` 泛化支援 `'core'`（`(61, 16)`、寬 4）；`src/render/vault-look.ts` 支援 `'core'` 玄武岩＋青銅鑲邊主道與調色陳設；`src/render/map-decor.ts` 補齊 `mine`/`shaft`/`core` 的 `regionalTint`、晶簇冷藍／琥珀光暈與首領廳石柱／火盆。
- `src/render/stairwell.ts` 擴充支援 `'dead-mine'`（`mine`、`shaft`、`core` 共 5 座嵌牆樓口；`mine → keep` 南口維持非嵌牆拱門）。
- 驗證結果：
  - `pnpm run build` 通過。
  - `brick-scan.test.ts`、`stairwell.test.ts`、`boss-arch.test.ts`、`brick-edge.test.ts`、`gate-frame.test.ts`、`vault-look.test.ts` 等 12 支 render 單元測試全過（283/283）。
  - `e2e/brick-walls.spec.ts` 與 `e2e/stairs.spec.ts` 全數通過（含 56/56 的 cave/brick-walls/stairs/cave-seams 批次），涵蓋 `mine`/`shaft`/`core` 左右兩欄樓口切換與 1F/2F 下樓口走近發現。
