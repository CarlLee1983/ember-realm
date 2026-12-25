# 01: 礦坑測試改從地圖資料查位置 ＋ 存檔按座遷移機制

**What to build:** 在不改變現有礦坑地圖與遊戲行為的前提下，建立後續四座都能共用的按座遷移接縫（`mineLayoutVersion`）與明確入口回退契約，並讓礦坑相關測試改從地圖資料查位置。

**Blocked by:** 無（Wave 1 確認後可立即開始）

**Status:** ready-for-agent

規格：[spec.md](../spec.md)

- [ ] 在 `src/core/save.ts` 新增獨立選填欄位 `mineLayoutVersion` 的驗證與通用搬移輔助函式（不更動 `dungeonLayoutVersion` 與 `saveVersion = 8`）
- [ ] `GameMap` 支援與 `world/explicit-entrances` 同名的選填 `entrance` 欄位，搬移優先讀 `entrance`，缺省才回退舊表
- [ ] 盤點並更新 `src/core/expedition.test.ts`、`src/core/hunts.test.ts`、`src/core/wildlife-content.test.ts` 中依賴礦坑舊座標的斷言，改用 `test-places.ts` 或地圖資料查詢
- [ ] 型別檢查、`pnpm test` 與 `src/core/save-dungeon-layout.test.ts` 通過
