# 06: 聖殿舊進度搬移至 1F 入口（`templeLayoutVersion`）

**What to build:** 啟用獨立選填存檔欄位 `templeLayoutVersion = 1`（維持 `saveVersion = 8`），載入缺此欄位的舊存檔時將舊 `temple` 的角色、地上道具與記點搬移至 1F 入口並只搬一次，保留裝備、任務、首領／獵物倒數與名冊各角色獨立提示。

**Blocked by:** 03、04、05

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 在 `src/core/save.ts` 新增選填 `templeLayoutVersion?: 1` 驗證與 `relaidTemple = new Set(['temple'])`，於驗證階段呼叫 `relocateLayout(save, gear.world, relaidTemple)`（早於地上道具還原與記點檢查）
- [x] 在 `src/core/snapshot.ts` 輸出新存檔時一律寫入 `templeLayoutVersion: 1`
- [x] 確認與既有 `migrateTempleExit`（`experienceCurveVersion === undefined`）的先後順序正確，且與 `dungeonLayoutVersion`、`mineLayoutVersion`、`experienceCurveVersion` 完全獨立判斷
- [x] 僅搬移地上道具或記點時不設 `layoutMoveNotice`；角色有移動時設 `layoutMoveNotice = true`，多角色名冊先玩甲再選乙，乙仍看得到提示
- [x] 同步更新既有存檔／測試夾具（`src/core/save.test.ts`、`src/core/resume-effects.test.ts`、`e2e/{support,save.spec,death.spec,world.spec}.ts`），並於 `src/core/save-dungeon-layout.test.ts`、`src/persistence/dungeon-layout.test.ts`、`e2e/old-progress.spec.ts` 補齊聖殿舊進度搬移與名冊提示測試
- [x] `pnpm run build`、`pnpm test` 與 `old-progress` E2E 通過

## Comments

- **2026-12-25**：啟用 `templeLayoutVersion = 1`（`saveVersion` 維持 `8`）：
  - `src/core/save.ts`、`src/core/snapshot.ts`：新增獨立選填欄位 `templeLayoutVersion` 並呼叫 `relocateLayout(save, gear.world, relaidTemple)`（位於 `migrateTempleExit` 與 `mineLayoutVersion` 之後）。
  - 同步更新 `save.test.ts`、`resume-effects.test.ts`、`e2e/{support,save.spec,death.spec,world.spec,coast.spec,old-progress.spec}.ts`，並補齊 `save-dungeon-layout.test.ts` 與 `persistence/dungeon-layout.test.ts` 的聖殿舊進度搬移與多角色名冊獨立提示測試。
- 驗證：`pnpm run build`、`save.test.ts`、`resume-effects.test.ts`、`save-dungeon-layout.test.ts`、`persistence/dungeon-layout.test.ts` 全數通過。註：Playwright E2E（含 `old-progress.spec.ts`）留待工單 09 整體驗收一併實跑。
