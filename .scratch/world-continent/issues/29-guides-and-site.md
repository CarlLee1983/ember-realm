# 29: 守衛台詞、官網與文件

**What to build:** 玩家不論問守衛、查官網或看玩家說明，得到的走法都符合新大陸。

**Blocked by:** 28（世界地圖的「大陸」頁）

**Status:** ready-for-agent

規格：[spec.md](../spec.md)

- [x] 餘燼渡與灰冠堡守衛的台詞改成新走法（爐火鎮一併改；`catalog.test.ts`「三位守衛指的是大陸上的走法」）
- [x] 官網鹽風灘、荒原、灰沼攻略與旅程頁改成走官道或從餘燼渡搭船；手寫攻略不寫戶外座標（`catalog.test.ts`「鹽風灘地區詳情…」「戶外練功區的探路不寫座標…」、`e2e/official-journey.spec.ts`）
- [x] 旅程頁有大陸總覽圖，與遊戲的大陸頁用同一份資料（`src/official/journey-continent.ts`；`e2e/official-journey.spec.ts` 四支大陸圖案例；`29-evidence/journey-{1440,768,320}.jpg`）
- [x] 圖鑑補上荒原西岸與插圖，並查得到船夫（`catalog.test.ts`「多張圖的練功區…」「兩位船夫…」；`29-evidence/book-rust-waste.jpg`）
- [x] 過去的更新公告不改；新公告留到發布版本時再寫（`src/official/updates.ts`、`CHANGELOG.md` 未在本次改動內）
- [x] 玩家說明、素材清單與專案規則文件同步，包含據點與練功區數量、存檔欄位（`README.md`、`docs/開始遊戲.txt`、`AGENTS.md`；`docs/assets.md` 既有大陸素材都已記，西岸插圖一筆由主代理補）
- [x] 用語表的「主路」不再以必經場景為前提（`GLOSSARY.md`「主路」與「官道」的 _Avoid_）
- [x] 全文搜尋不到仍教人經聖殿進港的現行說明（搜尋指令與結果見 Comments）

## Comments

- 2026-12-25 前面各票留下的過期文字：爐火鎮與餘燼渡、灰冠堡守衛的指路台詞；`src/official/journey.ts`、`region-advice.ts` 仍寫「從熄燈聖殿南門進引燈港」，`region-advice.ts` 另有寫死的荒原座標（91, 16）。
- 2026-12-25 票 23 之後：`README.md:26`、`docs/開始遊戲.txt:59`、`src/official/region-advice.ts:13` 仍寫船塢的「直橋、外舷」。
- 2026-12-26 全文搜尋（排除 `updates.ts`、`docs/research`、`docs/adr`；`CHANGELOG.md` 不在搜尋範圍）。指令一：`rg -n '聖殿南門|熄燈聖殿.{0,12}(進|到|抵)(引燈)?港|聖殿.{0,6}(南門)?進港|從(熄燈)?聖殿.{0,12}引燈|直橋|外舷|鹽堤|潮橋|主街向南|直接入港' src docs README.md AGENTS.md GLOSSARY.md official.html index.html -g '!updates.ts' -g '!docs/research/**' -g '!docs/adr/**'`，只剩 `src/core/west-bank.test.ts:93` 的測試名稱「聖殿南門封掉」。指令二：`rg -n '[（(][0-9]{1,3}[,，] ?[0-9]{1,3}[)）]' docs/開始遊戲.txt README.md GLOSSARY.md AGENTS.md official.html src/official src/data/town-map.ts src/data/ferry-map.ts src/data/keep-map.ts`，只剩獨立場景的座標（礦坑（24, 3）、回燈塔望海臺（15, 37））與程式碼 `scrollTo(0, 0)`。`official.html` 的世界故事原本寫「推開聖殿南門」，一併改掉。
- 2026-12-26 查證時修正的舊座標：攻略的礦坑（25, 3）實際獵物在 (24, 3)；玩家說明的焦風峽谷（20, 42）極光弓衛早已不在該格，改寫方位。
- 2026-12-26 官網大陸圖在窄螢幕（圖寬不到 440 px）只寫名稱、同一場景只標一個門口（`continentSvg` 的 `compact`；`continent.test.ts`「窄圖的標籤不帶等級段…」、`e2e/official-journey.spec.ts`）。`29-evidence/journey-320.jpg` 的官道、小徑與海岸認得出來；遊戲內大陸頁不受影響。
- 2026-12-26 廢爐鍛坊不另生插圖，官網沿用地城的（`src/official/map-illustration.ts`；`catalog.test.ts`「多張圖的練功區…」「每個練功區的每張地圖都有插圖檔」）。西岸插圖 `wastes-west.png` 目前是待使用者確認的樣張，未隨本票提交，`docs/assets.md` 那一筆由主代理補。
