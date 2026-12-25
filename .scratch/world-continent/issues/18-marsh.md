# 18: 灰沼移到灰冠堡北門外

**What to build:** 玩家出灰冠堡北門就是灰沼，也能從堡外西側小徑繞過堡前。通往風鳴高地的山口先封著，等高地完成再開。

**Blocked by:** 17（鏽蝕荒原東塊與灰冠堡西門）

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 灰沼依白模格局重畫（80×64），入口在灰冠堡北門側（`marsh.test.ts`「左上角」「接口」）
- [x] 西側小徑在灰冠堡西門外與官道交會（`marsh.test.ts`「西側小徑」「走到灰沼深處」「封住北門」）
- [x] 山口兩側預留 12 格沒有主動怪的範圍；首領在離入口最遠處，但不擋山口的小徑（`marsh.test.ts`「山口」兩例、「首領」；高地那一側的 12 格由票 20 重畫時處理）
- [x] 怪物維持現有密度與種類；首領與獵物的 id、重生計時 id 沿用，獵物各佔岔路或盡頭（`marsh.test.ts`「密度」「首領」「獵物」；「岔路或盡頭」只驗到離小徑至少 5 格、彼此至少 12 格）
- [x] 城門落腳點不被主動怪看到；在灰沼死亡與回城都回灰冠堡（`marsh.test.ts`「落腳點」「死亡」「回城卷軸」）
- [x] 寫死的地貌、水岸與擺設跟著重放（`atlas-region`、`landscape-layout`、`landscape-mix` 的重疊區處理與測試；其餘以截圖目視）
- [x] 焦風峽谷暫接灰冠堡南門，仍可從爐火鎮走到每一區（`marsh.test.ts`「穿過場景切換點」、`wastes-east.test.ts`「爐火鎮走到每一區」）

## Comments

- 做法：取白模的灰沼矩形當底稿，一格寬碎石小徑依白模曲線重畫，手工加草地小島、封山口，寫成 `src/data/marsh-map.ts`（80×64、45 個一般生成點加 5 隻獵物，2675 格可走；密度與舊圖差在 1% 內）。
- 重疊規則（主導者授權的介面決定）：`checkOutdoors` 只允許據點蓋過野外，被蓋住的野外格要不可走、沒有生成點與切換點；`withOverland` 把據點排在區域清單前面，`regionAt` 取第一個命中、拼接時據點最後寫；世界地圖單區圖幅、地標規劃與地景漸層都把被蓋住的部分排除。
- 暫時狀態（主導者裁定）：風鳴高地的暫時位置 (120,58) 會和灰沼重疊，不改地圖沒有不重疊的位置，所以先移出 `world.outdoors`，野外與高地以既有切換點換場景；練功區、據點、回城與死亡不變（`expedition.test.ts` 的 field/highlands、`overland-travel.test.ts`「風鳴高地」兩例）。票 19 重畫野外時（野外移到 x60–131，高地就能放在 x≥132、y<66）先放回連續戶外。
- 票 19 放回的驗收（只能用高地驗）：
  - `overland-travel.test.ts`：`['field', 'highlands']` 從換場那一組移回跨區步行那一組。
  - `overland.test.ts`：戶外區域清單放回高地、獨立場景清單拿掉高地、接壤清單放回 `field/highlands`、切換點總數重算。
  - `landscape-mix.test.ts`：放回 field 與 highlands 的漸層取樣。
  - `landscape-layout.test.ts`：副本門集合拿掉 `highlands`。
  - `waterfront.test.ts`：高地的泊船改回查大陸實體圖。
- 已改用其他接壤驗同一行為：東西向跨區步行與漸層用 `wastes↔keep`，E2E `landscape.spec.ts` 的往返步行用 `wastes↔marsh` 小徑。
- 焦風峽谷放在 (184,146) 而非 (182,146)：它的路在第 11、12 欄，這樣才對齊灰冠堡南門，峽谷地圖不必改地形；票 21 重畫時改成 (182,146)。
- 因此調整的既有測試：`overland.test.ts`、`overland-travel.test.ts`（跨界追擊改在荒原與灰沼交界，測試內把一隻鏽角公羊挪到交界旁；追回灰沼後的遠程斷言改為近戰命中）、`town.test.ts`、`wastes-east.test.ts`、`monster-patrol.test.ts`、`pathfinding-overland.test.ts`、`balance-bot.test.ts`、`waterfront.test.ts`、`landscape-layout.test.ts`、`landscape-mix.test.ts`、E2E `art` 與 `landscape`。
- 留給後續：灰冠堡守衛台詞的南北門走法已不符（票 29）。平衡量測（`test:balance`、`test:slow`）未跑（票 31）。
