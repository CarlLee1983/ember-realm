# 15: 每張圖明確指定入口，世界檢查改規則

**What to build:** 每張練功地圖都明確指定入口（靠綁定據點那一側的落腳點），不再依離起點隔幾張圖推算。遊戲行為不變，但世界不必再是一條線才通得過檢查。

**Blocked by:** None (can start immediately)

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 每張練功地圖都有指定入口；缺少、走不到或落在切換點上會被世界檢查擋下（`world-check.test.ts`「世界資料檢查：練功地圖的入口」四支）
- [x] 首領離入口最遠、淺處怪比深處怪近，兩項檢查都改用指定入口（`world-check-spawns.test.ts`「首領遠近與淺深處都從地圖指定的入口起算」）
- [x] 地城的舊座標搬移改讀指定入口，不依賴切換點的排列順序；同一張圖有兩個通往地城的切換點時，仍落在北口（`save-dungeon-layout.test.ts`「野外有兩個通往地城的切換點、南口排在前面時」）
- [x] 拿掉「練功區的順序要和離起點的順序一致」；等級段相接、每區走得到等規則保留（`world-check.test.ts` 練功區表各支）
- [x] 以小型測試世界驗證：高等區離起點比低等區近時可以通過（`world-check.test.ts`「高等區離起點比低等區近也可以」）
- [x] 既有測試全過（見下方 Comments）

## Comments

做法：`GameMap` 加選填 `entrance`（當地座標），17 張非據點地圖各填一格，值取改版前 `entranceTiles()` 推算結果的第一格（兩格寬的門只取第一格）。`checkWorld` 新增 `checkEntrances`（排在據點檢查之後，沒有據點的世界仍先報據點問題）；「走不到」指從任何一個送進這張圖的落腳點都走不到。`withOverland` 的物理圖把入口轉成大陸座標。舊進度的 `moveToEntrance(tile, world, maps)` 只搬 `maps` 列出的圖，票 25 搬戶外圖可沿用。

因資料表示方式改變而調整的既有測試：

- `save-dungeon-layout.test.ts`「世界資料缺少切換點時丟出錯誤」改成缺少指定入口時丟出錯誤：搬移不再查切換點。
- `world-check.test.ts`「區的順序要和從起點走過去的順序一致」整支換成反向的通過案例：規則本身移除。
- `test-worlds.ts`、`test-quests.ts`、`world.test.ts`、`death.test.ts`、`settlements.test.ts`、`stairs.test.ts`、`src/dev-trials.ts` 的非據點地圖補 `entrance`，斷言未放寬。

驗證：`pnpm exec tsc --noEmit` 通過；`pnpm test` 3097 支中 3096 通過，`monster-patrol.test.ts`「正式八區首領都能在玩家附近被動巡邏」在系統負載約 45 時逾時（20 秒），單獨重跑該檔 24 支全過。E2E `e2e/old-progress.spec.ts` 通過（46201 被另一個 session 的 dev server 占用逾 30 分鐘，改用暫時設定在 46215 開自己的 server，設定檔跑完已刪除）。
