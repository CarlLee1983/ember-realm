# 05: 掉寶、背包、裝備

**What to build:** 怪物死亡時依掉寶表在地上掉出固定道具與金幣，道具名稱依稀有度上色、稀有掉落有特別訊息；玩家點地上的道具，角色走過去撿起，訊息欄顯示撿到什麼；地上道具過一段時間消失。背包視窗列出道具與重量，可穿上或卸下武器與防具（穿前看到新舊比較）、丟棄道具，裝備改變衍生數值。

**Blocked by:** 03（打第一隻怪：戰鬥、經驗、升級）

**Status:** resolved

- [x] 道具、掉寶表以資料定義；道具有稀有度，無隨機詞綴
- [x] 固定種子下，擊殺特製測試怪得到預期的掉落（Vitest）
- [x] 核心支援撿取、穿上、卸下、丟棄指令；撿取需走到道具旁
- [x] 地上道具到時消失
- [x] 穿脫裝備後衍生數值變化以字面期望值驗證
- [x] 金幣累積於角色並在介面顯示
- [x] 存檔擴充：背包、裝備、金幣（往返測試）
- [x] Playwright：擊殺怪物後撿起掉落，背包出現該道具

參考：`.scratch/first-playable/spec.md`、`GLOSSARY.md`、`docs/adr/`。

## Answer

- 道具在 `src/data/items.ts`（id、名稱、種類、稀有度 普通／優良／稀有／史詩、重量、價格、裝備加成），掉寶表在怪物種類資料的 `loot` 欄位（`src/data/loot.ts` 定義型別與停留時間）；兩者都經 `createGame` 的 `items`／`monsterKinds` 注入。
- 核心拆成 `src/core/loot.ts`（抽選、地上掉落物）、`inventory.ts`（背包、裝備、重量、存檔還原）、`items.ts`（道具資料轉快照用的形狀）。抽選用 `LootRates`（drop 乘在每個機率上封頂 1、gold 乘在金幣數量上）參數、預設 1；ticket 11 接倍率時只需傳入，目前沒有入口所以沒有核心入口的測試。
- 指令：`pick-up`、`equip`、`unequip`、`drop`；事件：`loot-dropped`、`picked-up`、`item-expired`、`dropped`、`equipped`、`unequipped`。快照新增 `groundItems`、`inventory`（含每件背包裝備穿上後的衍生數值 `statsIfEquipped`）、`player.pickupTarget`。
- 裝備加成限 attack／defense／hit／dodge（不含 HP／MP 上限），卸下時不必處理目前 HP／MP 超過上限；穿在身上的裝備計入總重量。
- 存檔仍是 version 1，新增 `inventory`（gold、pack、equipment）為必填；開發期間沒有舊存檔需要相容。不存的狀態：地上的掉落物（只停留 60 秒，重新載入視同消失；ticket 10 的死亡掉裝備若要跨重載保留需另行處理）。
- 介面：背包視窗按 `I`；地上掉落物是色塊（金幣圓形、道具菱形，顏色依稀有度，稀有以上有名稱標籤），點擊即走過去撿；訊息欄每行可各自上色；底部面板顯示金幣。
