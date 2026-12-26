# 05: 舊逆潮水道進度搬移（`sluiceLayoutVersion = 1`）

**What to build:** 維持 `saveVersion = 8`，新增獨立選填頂層欄位 `sluiceLayoutVersion = 1`，讀入缺欄位的舊存檔時以共用 `relocateLayout` 將舊 `sluice` 的角色、地上道具與記點搬移至 1F 入口，保留首領倒數與傭兵契約。

**Blocked by:** 01, 03, 04

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] `src/core/save.ts` 新增 `sluiceLayoutVersion = 1`、`relaidSluice = new Set(['sluice'])` 與遷移分支
- [x] `src/core/snapshot.ts` 輸出 `sluiceLayoutVersion`
- [x] 補齊測試：`src/core/save-dungeon-layout.test.ts`（搬移、只搬一次、首領倒數保留、與 `dungeon`/`mine`/`temple`/`experienceCurveVersion` 獨立）、`src/core/save.test.ts`、`src/core/resume-effects.test.ts`、`src/persistence/dungeon-layout.test.ts`、`e2e/old-progress.spec.ts`

## Comments

- **2026-12-25**：完成 `sluiceLayoutVersion = 1`（維持 `saveVersion = 8`），複用 `relocateLayout`；同步更新 `e2e/support.ts`、`e2e/save.spec.ts`、`e2e/death.spec.ts`、`e2e/world.spec.ts`、`e2e/old-progress.spec.ts`。相關單元測試全數通過（E2E 留待工單 08 整體驗收實跑）。
