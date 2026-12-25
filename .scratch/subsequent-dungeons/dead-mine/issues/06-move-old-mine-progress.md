# 06: 礦坑舊進度搬移至同層入口

**What to build:** 載入缺 `mineLayoutVersion` 的舊存檔（含多角色名冊與舊備份匯入）時，將 `mine`、`shaft`、`core` 的角色、地上道具與記點搬移到同層入口並只搬一次，保留全部裝備、任務、首領倒數與各角色獨立提示。

**Blocked by:** 03、04、05

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 缺 `mineLayoutVersion` 時在驗證階段完成三張舊圖搬移（早於地上道具還原與記點檢查），完成後寫入 `mineLayoutVersion = 1`
- [x] 地上道具保留剩餘時間；僅搬道具或記點時不發移動提示
- [x] 角色有移動時設 `layoutMoveNotice = true`，多角色名冊先玩甲再選乙，乙仍看到提示
- [x] 與 `dungeonLayoutVersion`、`experienceCurveVersion` 完全獨立判斷，不互相干擾
- [x] 補齊單元測試（含 `mine-layout` 搬移、二次讀入不重搬、名冊提示）與相關 E2E

## Comments
- 新增 `mineLayoutVersion = 1` 於 `src/core/save.ts`（`saveVersion` 維持 `8`）與 `src/core/snapshot.ts`，透過 `relocateLayout` 搬移 `mine`、`shaft`、`core`。
- 同步更新 `src/core/save.test.ts`、`src/core/resume-effects.test.ts`、`e2e/{support,save.spec,death.spec,world.spec}.ts`；並於 `src/core/save-dungeon-layout.test.ts`、`src/persistence/dungeon-layout.test.ts`、`e2e/old-progress.spec.ts` 補齊礦坑舊進度搬移與名冊提示測試。
- 驗證：完整 `pnpm test`（236/236，3,156 tests）與 `pnpm run build` 通過。註：本次未實際執行 Playwright E2E（只更新並新增案例）。
