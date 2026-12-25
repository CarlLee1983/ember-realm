# 25: 舊進度搬到大陸

**What to build:** 舊存檔照常可用。留在重畫野外的角色、掉落物與記點會移到該區靠據點的入口，角色被移動時看到一次說明。

**Blocked by:** 15（每張圖明確指定入口，世界檢查改規則）

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 存檔版本維持 8，加選填的「大陸格局版本」，新存檔一律寫入，與地城格局、經驗曲線版本各自獨立判斷
- [x] 沒有這個欄位時，野外、風鳴高地、鏽蝕荒原、灰沼、焦風峽谷、鹽風灘、折桅船塢上的角色、地上物品與記點都搬到指定入口，碰巧可走的座標也搬；第二次讀入不再搬
- [x] 據點與獨立場景的座標不動；地上物品保留剩餘時間
- [x] 角色被移動時提示一次「大陸地形已改變，你回到了本區入口」；只搬物品或記點時不提示
- [x] 多角色名冊與匯入的舊備份都適用，後選的角色仍看到自己的提示
- [x] 同時缺地城與大陸格局版本的更舊存檔，兩種搬移各自正確
- [x] 等級、裝備、任務、到訪據點、下樓口與重生倒數保留；新欄位存出再讀入一致
- [x] 測試從資料查入口，不寫死座標；換地圖期間不必跟著改

## Comments

做法：存檔加選填的 `continentLayoutVersion`（值 1，版本仍為 8）與 `continentMoveNotice`。`parseSave` 用同一個 `relocate` 處理地城與大陸兩次搬移，入口讀 `world.maps[id].entrance`；提示是新事件 `continent-layout-moved`，寫出與取走方式和地城的相同。

因存檔資料多了欄位而調整的既有測試（斷言未放寬）：

- `save.test.ts`、`resume-effects.test.ts`：期望的存檔物件補 `continentLayoutVersion`。
- `save-dungeon-layout.test.ts`「field／foundry 上的角色不動」：夾具帶大陸格局版本，否則野外那格會被大陸搬移搬走。
- `test-old-saves.ts` 的 `oldSave`：同時拿掉兩個格局版本。
- `src/persistence/dungeon-layout.test.ts` 改名 `layout-notice.test.ts`，原三個名冊情境對地城與大陸各跑一次。
- E2E 的手寫存檔夾具補 `continentLayoutVersion`。

驗證：`pnpm exec tsc --noEmit` 通過；`pnpm test` 236 檔 3197 支全過；E2E `old-progress`、`save`、`character-select`、`world`、`death` 共 30 支全過（其餘只補夾具欄位的 E2E 沒有重跑）。沒有跑 `test:balance`、`test:slow` 與全套 E2E。
