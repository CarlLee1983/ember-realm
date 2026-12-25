# 交接：大陸改版，從票 28 接續

寫於 2026-12-25。票 14–27 全部 resolved，剩 28、29、30、31、32。

## 位置

- 工作樹：`/Users/carl/Dev/Carl/GameRepo/games/ember-realm-world`，分支 `world/continent`，未 push，沒有併入 `main`。
- 工單：`/Users/carl/Dev/Carl/GameRepo/games/ember-realm-world/.scratch/world-continent/issues`；規格：`/Users/carl/Dev/Carl/GameRepo/games/ember-realm-world/.scratch/world-continent/spec.md`。
- 票 27 的截圖：`/Users/carl/Dev/Carl/GameRepo/games/ember-realm-world/.scratch/world-continent/27-evidence/`。

## 使用者已經交代的順序

使用者原話：「票 27 完成後接著做票 28」「票 28 完成後接著做票 29」「票 29 完成後準備票 30 的試走環境」「票 30 試走確認後接著做票 31」「票 31 完成後接著做票 32」。
上個 session 的對話太長，做完票 27 就停在這裡；票 28 還沒開始，沒有半成品。

使用者只授權在 `world/continent` 上提交與併入工作分支。push、併入 `main`、發版都沒有授權，由使用者決定。

## 已定案

- 船夫造型、三張新圖（石造城門、港口木門、礁岩回燈塔）、路面畫風，使用者都確認過。
- 船塢砂土照使用者意見調暗（`dc67b5f`）。
- imagegen 額度用完時，使用者選擇「改用 Codex 內建生圖」。

## 我答應使用者的事

- 新圖先給使用者看樣張，確認後才併回。
- 票 28：附幾種視窗大小的截圖；內容由世界資料產生，票 29 的官網旅程頁共用同一份。
- 票 29：守衛台詞、官網攻略與旅程頁（含大陸總覽圖）、圖鑑補荒原西岸與船夫、玩家說明、素材清單、`AGENTS.md`、`GLOSSARY` 的「主路」。過去的公告不改，新公告等發版再寫。已知的過期文字列在票 29 的 Comments。
- 票 30：試玩版用獨立網址埠，不動使用者的存檔；爐火鎮、餘燼渡、灰冠堡、引燈港都能起步。附可點開的網址、開關方式，以及簡短清單：三條官道、東側小徑、航線，加上四個判斷（認得路、官道安全、小徑來得及回頭、岔路值得走）。意見逐條記進票 30，改完再請使用者確認。
- 票 31：需要改經驗或掉寶時，先把數字拿給使用者看再動。
- 票 32：全套單元測試與 E2E、全部平衡測試、幀率前後量測、舊存檔驗證、清暫時物。

## 驗證狀態

`d25adff`（票 27 併入後）的檔案內容和代理測過的 `a8c05a2` 完全相同，之後只有文件提交。

- `tsc`：我在合併後跑過，通過。
- 代理在 `a8c05a2` 跑的：`pnpm test` 3420/3420、build 通過、E2E landscape／world／coast／boat／art／minimap 38/38。
- E2E walk、teleport、quests、brick-walls 上次通過是在 `daa9216`，field-guides 是在 `e76a7b0`；之後沒重跑。
- 本輪沒跑過：`test:slow`、`test:balance`、`test:balance-chain`、`test:balance-full`、完整的全套 E2E（一次誤跑到 137 支時中斷，當時 0 失敗）。留給票 31、32。
- `monster-patrol.test.ts` 的「開放大陸野外怪物能自然漫步」在機器忙碌時會超過 30 秒上限（單獨跑 13.7 秒）。

走動幀率（GPU，改版前 `33d7307` 對 `a8c05a2`，代理量測）：西岸各 6 次，平均約 16.7 ms、p95 17 ms 兩邊相同，超過 50 ms 的格數合計 0 對 1；荒原各 3 次，兩邊都是 0。這裡的「改版前」是票 27 之前，不是大陸改版之前，票 32 要另外和大陸改版前比。

## 刻意維持現狀

- 爐火鎮、餘燼渡、引燈港的門柱只畫不擋路，角色可以穿過。要擋路得改據點地圖並重驗步數；使用者試走覺得突兀再改。
- 船夫的確認視窗開著時角色被移走，看不到拒絕原因（服務視窗的共用行為）。
- 舊存檔的歸途記點剛好在回燈塔 (10,1) 會消失，只影響一格。

## 還沒確認

- 重複進出區塊的記憶體用量只由審查讀程式推論不會累積，沒有實測。
- 走動時曾出現一次 383 ms 的格，沒有重現，原因不明。
- `map-layer.ts` 把 `section.roads` 傳給鋪路面的呼叫點沒有單元測試。

## 做法備忘

- 分工：`implementer` 寫、`code-reviewer` 審，主代理核對後 `git merge --no-ff`。implementer 線最多兩條；每張票用新的 implementer。
- E2E 埠 46201 目前可能被 `/Users/carl/Dev/Carl/GameRepo/games/ember-realm-dungeons` 的 dev server 占用，那是別的 session 的，不要關。本輪改用不進版控的暫時設定走 46227，跑完刪掉。
- E2E 用完整檔名指定：只寫 `boat` 會比對到工作樹路徑，變成跑全套。
- Codex 生圖：`codex exec --skip-git-repo-check -s workspace-write -C <空目錄> -i <參考圖> - < prompt.txt`，底色用純 #FF00FF，去背參考 `art-source/ferryman/build.py`，一次只跑一個。

## 清理

本輪的四個代理已停止，`ember-boat`、`ember-dock` 兩個工作樹與 `world/look-ground`、`world/look-structures` 分支已移除。其他工作樹與分支不是本輪建立的，沒有動。票 32 清暫時物時，這份交接檔也可以刪。
