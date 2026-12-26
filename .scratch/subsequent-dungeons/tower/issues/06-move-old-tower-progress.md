# 06: 舊進度搬移（`towerLayoutVersion = 1`）

**What to build:** 啟用獨立選填存檔欄位 `towerLayoutVersion = 1`（維持 `saveVersion = 8`），將舊存檔中落在 `tower` 的角色、地上道具與記點搬移至 1F `tower.entrance` 並提示一次，與既有四個格局版本欄位及 `experienceCurveVersion` 完全獨立判斷。

**Blocked by:** 03

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] `src/core/save.ts`：新增並匯出 `towerLayoutVersion = 1`，於 schema 加入選填欄位 `towerLayoutVersion: z.literal(towerLayoutVersion).optional()`，新增 `relaidTower: ReadonlySet<string> = new Set(['tower'])`，缺欄位時呼叫 `relocateLayout(save, gear.world, relaidTower)` 並寫入 `towerLayoutVersion = 1`
- [x] `src/core/snapshot.ts`：存檔輸出帶上 `towerLayoutVersion`
- [x] 確認角色實際移動時設 `layoutMoveNotice = true`，多角色名冊各自保留提示；裝備、任務、`foundStairs` 與 `tower-boss` 重生倒數全數保留
- [x] 更新並通過 `src/core/save.test.ts`、`src/core/resume-effects.test.ts`、`src/core/save-dungeon-layout.test.ts`、`src/persistence/dungeon-layout.test.ts`（`e2e/old-progress.spec.ts` 留待工單 09 全量 E2E 驗證）

## Comments

- **2026-12-26**：已啟用獨立 `towerLayoutVersion = 1`（維持 `saveVersion = 8`），`save.test.ts`、`resume-effects.test.ts`、`save-dungeon-layout.test.ts` 與 `persistence/dungeon-layout.test.ts` 全數通過。
