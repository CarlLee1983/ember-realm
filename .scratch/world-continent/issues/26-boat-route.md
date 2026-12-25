# 26: 航線

**What to build:** 玩家在餘燼渡東側碼頭或引燈港東側突堤找船夫，確認後付 300 金幣直接到對岸，不必先到訪過。

**Blocked by:** 22（荒原西岸、鹽風灘與引燈港）

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 兩端碼頭各一位船夫，是新的 NPC 角色，不列入據點必備角色；名稱與 id 和「老船工」分得開（`boat.test.ts`「快照的船夫帶目的地與票價」；`settlement-roles.ts` 沒有改）
- [x] 對話視窗寫明目的地與票價，確認才成交，取消不扣錢（`e2e/boat.spec.ts`「取消不扣錢，確認後付 300 金幣到引燈港」）
- [x] 離船夫太遠或金幣不足時被拒，不扣錢、不改狀態；金幣不足時按鈕停用並寫出差額（`boat.test.ts`「金幣 299／離船夫太遠：被拒」、「還沒有角色」；`e2e/boat.spec.ts`「金幣不足：按鈕停用並寫出差額」）
- [x] 兩個方向都是 300 金幣，不受聲望與金幣倍率影響；不檢查到訪與等級（`boat.test.ts` 兩個方向、「聲望與金幣倍率不影響票價」、「1 級、沒到訪過引燈港也能搭」）
- [x] 下船落在對岸碼頭，算到訪並觸發存檔；同伴跟著過河，戶外怪物與重生計時保留（`boat.test.ts`「下船算到訪並存檔」、「同伴一起過河，首領重生計時保留」、「受傷的戶外怪物保留血量，死掉的照原本的剩餘時間重生」）
- [x] 船票不進背包；限時傳送道具與歸途戒指不受影響（`boat.test.ts`「船票不在背包」、「引路到對岸船夫是走過去的」；限時傳送道具與歸途戒指的程式未改，`teleport.test.ts`、`hearth-ring.test.ts` 照舊通過）
- [x] 核心測試含金幣剛好與差 1；瀏覽器測試含確認、取消與金幣不足（`boat.test.ts`「金幣剛好 300」與「金幣 299」；`e2e/boat.spec.ts`）

## Comments

- 做法：NPC 身分 `ferryman` 的資料帶 `to` 與 `arrival`（對岸當地座標）；指令 `take-boat`（`src/core/boat.ts`）走傳送共用的 `travelTo`，發 `boarded-boat` 與 `save-due`。票價在 `src/data/boat.ts`。世界檢查 `checkFerries`（`world-check.test.ts`「航線」）。餘燼渡船夫在東側小碼頭 (40,4)、落腳 (39,4)；引燈港在東側突堤 (25,12)、落腳 (24,12)。
- 船票不存新狀態：付款當下就用掉、直接過河，沒有「持有船票」的期間，所以不進背包、存檔欄位不變。
- 判斷：`boarded-boat` 列入 `isTravel`（鏡頭、受擊姿勢照瞬間換位置處理），但不畫傳送光效、不出音效（`travel-fx-view.test.ts`「搭船只換位置」）。
- 船夫原畫：imagegen 回 429「Provider HTTP 錯誤 429: You have no credits remaining. Add credits to continue using the API at https://platform.openai.com/settings/organization/billing/.」，使用者同意改用 Codex 內建生圖，造型經使用者定案。兩位船夫共用造型（`docs/assets.md`「航線船夫」、提示詞在 `art-source/ferryman/prompts.md`）；`ferryman` 身分的備援圖用 `actors/quest-giver`。
- 因資料改變而調整的既有測試：`overland.test.ts` 可走格 19786 → 19784（兩位船夫各佔一格）、NPC 32 → 34；`full-frames.test.ts` 圖集 350 → 352、基本外觀 258 → 260。
- 留給後續：官網攻略、旅程頁與 `README.md` 仍寫從聖殿南門進港，航線的說明一併放在票 29；大陸頁標航線屬票 28。
- 驗證：`pnpm exec tsc --noEmit`、`pnpm run build` 通過；E2E `boat`、`art`、`official-book`、`coast`、`town-services` 共 39 支全過。`pnpm test` 第二輪 3374 支過 3373，一支 `smith-tracker.test.ts` 在負載 25–45 下逾時，單獨跑 5 支全過（第一輪逾時的是 `monster-patrol.test.ts`，單獨跑通過）。`test:balance`、`test:slow`、全套 E2E 依指示未跑。
- 審查修正：`e2e/world.spec.ts` 的餘燼渡身分集合補 `ferryman`；怪物與重生計時改用小型戶外世界驗（暫時改成重置怪物、清空重生佇列都會紅）；補「太遠且金幣 299」的判定順序（對調兩個檢查會紅）；世界檢查擋下落腳點與 NPC 同格（拿掉會紅）。E2E `world.spec.ts` 8 支全過（46201 被另一個 repo 的 dev server 占用，用暫時設定改走 46227，設定已刪）。
- 已知不處理：確認視窗開著時角色被移走，船夫視窗會直接關掉、看不到拒絕原因；這是服務視窗的共用行為。
