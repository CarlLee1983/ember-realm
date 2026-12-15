# AGENTS.md

Ember Realm 的遊戲專屬規則。跨遊戲共用的規則在上層 GameRepo 的 `AGENTS.md`。

## 指令

| 指令 | 用途 |
| --- | --- |
| `npm run dev` | 開發伺服器（綁 127.0.0.1） |
| `npm run build` | `tsc --noEmit` 型別檢查後 `vite build` |
| `npm test` | Vitest，只跑 `src/**/*.test.ts` |
| `npm run test:coverage` | Vitest 加 v8 覆蓋率，只量 `src/core/`（排除測試、`test-support.ts` 與 `balance-bot*.ts`：後兩者不是遊戲規則）；目前行覆蓋率約 99.9% |
| `npm run test:e2e` | Playwright，測試在 `e2e/`，自動啟動 dev server（port 46201） |

## 分層（ADR 0002）

- `src/core/`：遊戲規則，純 TypeScript，**不得 import `phaser`**。單一入口 `createGame({ world, random, monsterKinds, items, skills, classes, weaponTypes, equipmentSlots, enhancement, deathRules?, reputationRules?, quests?, save? })`（`deathRules`、`reputationRules` 缺省用 `src/data/death.ts`、`src/data/reputation.ts`，測試經 `TestGameOptions` 注入以測邊界；`quests` 是等級任務表，缺省沒有任務，正式遊戲與 balance-bot 傳 `src/data/quests.ts`）（`classes` 是職業資料表（含技能清單與起始配備），核心只查表；`weaponTypes`、`equipmentSlots` 是武器類型與裝備欄位表（欄位帶 `enhanceClass` 強化類別與 `required` 必要旗標），`enhancement` 是強化資料（`src/data/enhancement.ts`：階數上限、各類別安全線與每階加成、成功率表、熾燃權重），`createSession` 以 `checkGearData`、`checkEnhancementData` 檢查道具、欄位、職業清單與強化資料的一致性；`Game.classes`、`Game.weaponTypes`、`Game.equipmentSlots`、`Game.enhancementRules`（道具、欄位與強化資料，畫面餵給 `previewEnhance`）讓畫面層讀同一份）：下指令（`dispatch`）、以固定步長推進時間（`advance`）、讀唯讀快照（`snapshot`）、取走事件流（`drainEvents`）、取出可存狀態（`save(savedAt)`，時鐘由呼叫端給）。亂數只能由 `random` 注入（核心不用 `Math.random`）。核心狀態只由核心自己寫，外部拿到的快照是凍結的。
- `src/core/game.ts` 只組裝：`session.ts` 持有一局的可變狀態（`Session`），其餘模組都是對它操作的函式，各管一塊規則：`commands/`（指令依領域分派）、`tick.ts`（每個步長的順序）、`fight.ts`（戰鬥與重生）、`travel.ts`（換地圖、回城、死亡重生）、`abilities.ts`（技能與消耗品）、`learning.ts`（技能學習：判定、來源、快照）、`ground-items.ts`（地上道具）、`snapshot.ts`（快照與存檔輸出）、`firing.ts`（出手檢查與結算）、`pursuit.ts`（玩家追擊目標）、`area.ts`／`sight.ts`（範圍選取、切比雪夫距離與視線，純函式）、`status.ts`／`hit.ts`（狀態與受擊結算的純規則）、`status-effects.ts`／`status-skills.ts`／`status-tick.ts`／`defense.ts`（對 `Session` 套用狀態、施放、逐步結算與玩家受擊，見「狀態效果與受擊結算」）。
- `src/render/`：Phaser 場景，只負責輸入、畫面與音效；透過核心入口操作遊戲，不直接改數值。例外：「值得特別提示」的掉寶（訊息欄、浮動文字、音效、地上標籤）只由 `src/render/notable.ts` 判定（稀有以上；史詩另用更醒目的訊息 `★★【史詩掉寶】…★★` 與 `epic-drop` 音效）。畫面可以 import 核心匯出的「不改狀態的純函式」（如 `deriveStats`、`checkCreation`、`nextThreshold`）做預覽與按鈕狀態；狀態變更只能經 `createGame` 的 `dispatch`。
- `src/persistence/`：localStorage 存取（注入 `StorageLike`，Vitest 用記憶體版）與自動存檔（收到核心的 `save-due` 事件、每 30 秒寫入）。不 import `phaser`。
- `src/data/`：資料定義（地圖、之後的道具、怪物、掉寶表等），與規則程式分離。
- 尋路使用 `easystarjs`（同步模式），不自己寫尋路。

## 測試

- 單元測試只走核心入口（`createGame`），對字面期望值斷言，用小型測試地圖；不測內部函式。例外是刻意用正式資料的幾支：`src/core/town.test.ts` 驗證世界資料（場景切換點都解得開且走得到、生成點引用的種類存在、預設倍率下一隻甲蟲得 60 點經驗）、`src/core/content.test.ts` 驗證內容資料一致性（無佔位名稱與重複名稱、掉寶表與商店引用的道具存在、每個掉寶條目的機率落在稀有度的機率帶內、史詩只在首領掉寶表、無孤兒道具、每個練功區有目標裝備、怪物隨區域成長）、`src/core/zones-content.test.ts` 驗證目標裝備的覆蓋與成長規則與首領資料、`src/core/boss.test.ts` 用小型資料驗證首領的重生間隔與經驗、金幣、掉寶結算、`src/core/balance.test.ts` 與 `balance-boss.test.ts` 跑平衡模擬（見「平衡」，各約 3 到 4 分鐘）、`src/core/art.test.ts` 驗證美術資料表與正式內容、`public/art/` 的檔案三方一致、`src/core/stats.test.ts` 直接驗證畫面也會呼叫的純函式 `nextThreshold`（門檻提示的查表結果）、`src/core/enhance.test.ts` 的預覽段直接驗證 `previewEnhance` 與 `src/core/enhancement.test.ts` 驗證 `enhancedName`、`effectiveBonuses`（畫面強化視窗與背包資訊也會呼叫這幾個純函式，成功率、安全與否與顯示名稱必須與核心一致，所以直接對字面值斷言；強化動作本身仍只走 `createGame`）。
- E2E 只測瀏覽器行為（載入、點擊、狀態改變）。開發／測試模式下 `window.__ember` 提供快照與格子座標換算，另有 `forceRandom(value|null)` 把核心亂數固定成某個值（掉寶等抽選要確定結果時用），正式建置不存在。

## 存檔

- 存檔結構與驗證（zod）在 `src/core/save.ts`，帶 `version`（目前 7：`character` 帶 `satiety`（飽食度，0 到 `satietyRules.max` 的整數，超出整筆拒絕）、`reputation`（整數，絕對值不得超過 `reputationRules.limit`，超出整筆拒絕）、`recoveryRecords`（復原紀錄，每筆 id、損失經驗、死亡時等級、價格、剩餘毫秒；編號不重複且小於 `nextRecordId`、筆數不得超過上限，載入時剩餘時間夾到期限）、`nextRecordId`；道具實例＝道具 id 加強化階 `enhancement`（非負整數，缺省 0）；背包與倉庫的條目、身上各欄位的格子（戒指兩格各一個實例）、地上道具都帶它，堆疊型道具帶強化階大於 0 整筆拒絕，載入時強化階超過資料上限夾到上限、掛在不可強化的欄位或道具上歸零；另有五項屬性、`classId`、`essenceUsed`、裝備為欄位 id 對道具實例陣列（戒指兩格）加獨立的 `ammo`（道具 id 與數量，彈藥欄整疊存（載入時數量夾到該彈藥的堆疊上限））、`learnedSkills`（已學技能 id：載入時資料表沒有的、不在該職業技能清單裡的丟掉、重複的只留一個，快捷欄引用沒學會或不存在的技能那格清成空格）；`parseSave`／`parseSaveText` 要傳入職業資料表與裝備資料（`SaveGear`：與 `GearRules` 同形，含道具、欄位、武器類型與強化資料），`classId` 必須在表內，屬性不得超過硬上限 35，HP/MP 不得超過該職業算出的上限加身上裝備的 HP／MP 上限加成（載入時裝備對不上被丟掉的，建立遊戲時再把 HP／MP 夾到實際上限），`highestLevel` 不得低於 `level`；版本 1 到 6 一律拒為 `unsupported-version`，不遷移；`inventory.gold` 超過金幣上限（`shopRules.goldCap`，20 億）或倉庫格數超過 `storageRules.slotLimit`（先依存檔內容計格、再丟資料表沒有的道具）整筆拒絕；負重階、倉庫已用格數、價格、飽食度累積時間都不存、載入時重新推導）；讀入一律經 `parseSave`／`parseSaveText`，被拒時回報原因，不丟例外，也不動 localStorage 現有的存檔。怪物不存（載入時依地圖重新生成，活著的首領滿 HP）；首領的重生計時存在 `bossRespawns`（首領生成點 id 對剩餘毫秒，非負整數，載入時接在新遊戲的時鐘上；資料裡沒有的 id 丟掉、超過該首領重生間隔的夾到間隔），版本不變；等級任務的狀態存在 `quests`（任務 id 對 `{ state: 'active', kills }`（擊殺計數，非負整數，收集型恆為 0、進度看背包）或 `{ state: 'done' }`；進行中的任務多於一個、計數為負或非整數整筆拒絕，載入時資料表沒有的任務丟掉、擊殺計數夾到需要的量），版本不變；地上的道具存在 `groundItems`（地圖 id、格子、道具 id 與強化階與數量或金幣數量、還剩多少毫秒；載入時接在新遊戲的時鐘上，道具名稱與稀有度依資料表重建，對不上的丟掉），死亡掉落的裝備因此撐得過重新載入；玩家位置存成 `player: { mapId, x, y }`，地圖 id 不在世界資料裡、或那格在該地圖上走不到時，載入回到城鎮出生點，金幣、背包、身上裝備存在 `inventory`，倉庫內容存在 `storage`；存檔裡資料表沒有的道具 id、欄位與存放欄位不符的裝備載入時丟掉（不退回背包）。
- **之後的 ticket 新增任何需要保留的狀態（背包、金幣、倍率、快捷欄、死亡與回城相關設定等）時，必須擴充存檔結構（必要時遞增版本）並補「存出再讀入」的往返測試**；不存的狀態要在 ticket 裡寫明理由。
- 啟動時讀到版本 1 的舊版存檔：原文複製到 `ember-realm:save.legacy`（`store.backUpRaw` 回報 `copied`；保留位置已有不同的另一份時回報 `needs-confirmation`，建角畫面要玩家勾選後才取代），建角畫面說明，選項視窗有「匯出舊版存檔」。其他讀不出來的存檔，原文先複製到 `ember-realm:save.corrupt` 再開新遊戲，建角畫面顯示說明；建角畫面也有「匯入存檔」（與選項視窗共用 `import-field.ts`），給換電腦的玩家。
- 背包視窗按 `I`、角色資訊按 `C`、技能視窗按 `K`、任務紀錄按 `J`、靜音按 `M`。選項視窗按 `O` 開關：顯示最後存檔時間，匯出／匯入 JSON；匯入成功後重新載入頁面。

## 平衡

- 內容資料（道具、怪物、掉寶表、商店價目、經驗曲線）已填成正式內容。練功區表在 `src/data/zones.ts`（單一來源，`content.test.ts`、`zones-content.test.ts`、`balance-bot.ts` 都讀它）：每區 `{ id, name, levels: { from, to }, monsters, boss }`——id、名稱、等級段（首尾相接）、區內一般怪物種類與首領種類（`monsters` 不含首領），沒有目標裝備清單。現有三區：近野外 1–12 級（甲蟲、飛蛾，首領灰燼巢母）、野外深處 12–22 級（野狼、灼喉蜥、野豬，首領灰燼狼王）、地城 22–28 級（小鬼、石像，首領熔鐵巨像）；等級段是依實測決定的資料值，不是先訂好再湊，改曲線或怪物經驗後要重量。
- 目標裝備由掉寶表推導（`targetGearOf`，`src/core/target-gear.ts`，內容測試與 balance-bot 共用）：只在該區怪物（含首領）掉寶表出現、稀有度為稀有或史詩的武器與防具；稀有的由一般怪掉，史詩只由首領掉。結構規則由 `zones-content.test.ts` 用正式資料強制：每區至少兩件稀有、涵蓋六種武器類型、每個要材質的必要欄位（欄位資料的 `required` 旗標）都有輕材質的稀有件（所有職業都穿得了輕材質）、身體欄另有中與重材質各一件、每區每個職業每個必要欄位都有穿得了的稀有件、每區有武器與防具的史詩、最低等級（`minLevel`）落在該區等級段內、往深一區同武器類型與同（欄位加材質）組合的最強目標裝備主要數值嚴格更高（武器看武器攻擊、法杖看魔法傷害、防具看防禦）、第一區的稀有目標強過商店賣的同類。新增職業或武器類型時這些規則會自動要求補內容。地城的頭手腳掉率比例是 1（其餘區 0.7）、小鬼與石像的經驗略調高（640／2100），是食物補給與麵餅掉落進來之後把地城裝備時間壓回窗口的調整。每區 12 件稀有目標（六種武器、輕材質頭手腳身、中與重身體）加 2 件首領史詩（鈍器與重甲）；地城的史詩是熔渣巨錘與煉火板甲，近野外與野外深處的由巢母與狼王掉。目標裝備的時間窗口靠 `minLevel` 與條目比例調：機器人遇到還穿不上的裝備不會先帶著等（背包負重吃不消，獵燼者尤其），核心拒絕穿上就賣掉、升級後再撿，所以湊齊時間 ≈ 到達最高 `minLevel` 的時間加幾分鐘找齊。守爐衛用得了的武器與身體：近野外 12、野外深處 22、地城武器 28／身體 27（都貼在等級段上緣，湊齊時間因此貼著練過等級段的時間）；頭手腳放得更早（10／18／25）；非守爐衛的武器放得更早，讓其他職業的前進不拖長。為了讓「到了等級就找得到」，守爐衛用得了的武器與身體在同區每一種怪都掉（比例 0.8，地城 1.0），頭手腳也是每種怪都掉（0.7）。
- 經驗曲線（`src/core/experience.ts`，起點 1,500、轉折 40 級，99 級）。怪物經驗隨區域遞增（甲蟲 6、飛蛾 7、野狼 55、灼喉蜥 62、野豬 100、小鬼 640、石像 2100），掉寶機率由稀有度基準加條目比例決定（見下一條），目標裝備的時間窗口靠最低等級與比例調（見上一條）。曲線字面值寫在 `progression.test.ts` 與 `death.test.ts`，改曲線要同步改。
- `src/core/balance-bot.ts`（純函式輔助在 `balance-bot-support.ts`，裝備判斷在 `balance-bot-gear.ts`，回城買賣與強化在 `balance-bot-shop.ts`）是腳本化的「典型玩家」，只經核心入口（dispatch、advance、snapshot、drainEvents）玩：點最近打得動的怪（近戰傷害扣防禦後 40 秒內打得倒）、只撿金幣、缺的藥水、不超過 6 張的普通強化卷軸與比身上好的必要欄位裝備、血低喝藥、脫戰休息、垃圾重了或沒藥就走回城鎮賣貨補給、有升級點數就分配（不用餘燼精華與屬性重置道具）。走路、休息、往返城鎮的時間都由核心照實算。
- 食物與負重：機器人管食物：補給清單含 3 份食物（回城買最划算的、挑戰首領時乘補給倍數），飽食度低於門檻加上一份食物的恢復量就吃，沒食物且飽食度低於 50% 就回城，負重到超重以上（被 `overloaded` 擋出手）也回城；機器人不使用倉庫、不買也不用重置道具。
- 裝備與強化：機器人管所有必要欄位（欄位資料的 `required` 旗標，武器、身體、頭、手、腳），穿得了不了由核心判定（穿戴指令被拒就記下當時等級、同等級不再試也不再撿同一件，不看 `minLevel`）。「比較好」先比它是第幾區的目標裝備（越深越好，非目標最低），同一區再比含強化的分數（快照的加成已含強化階），所以強化過的舊裝備不會讓機器人拒穿新區的目標裝備。回城時先補給（回城卷軸、藥水、箭矢、買得起的店裡裝備升級、技能書），剩下的金幣（補給預算之外）才買商人賣的普通強化卷軸，依武器、身體、頭、手、腳的順序在安全線以內強化身上的裝備；是否在安全線以內用核心匯出的 `previewEnhance` 判定，不賭過線、不用熾燃卷軸，所以強化毀損不會發生（`BotRun.destroyed` 為 0，測試守住）。
- 世界階段切片 2 的怪物與首領：每區多一種一般怪（近野外的焦殼螳、野外深處的餘燼鴉、地城的熔渣蝙蝠），重生間隔 8／9／10 分鐘；balance-classes 的 6 小時上限沒有放寬也無法縮回 3 小時（三區各 1 小時以上的下限加起來就已經逼近 3 小時），實測 15 級：守爐衛約 3.1 小時、煙行者 3.6、燼獵者 3.7、焰語者 4.3。燼獵者在 12 級以上負重逼近過載線（箭 130 支加身上裝備），過載會卡死機器人，所以建角點數分配 str 3、dex 3；焰語者深處的武器目標只有灼喉蜥掉，餘燼鴉也掉（比例 0.5）。
- 練功區前進條件：等級到了下一區的等級段起點，且目前區每個必要欄位都穿著這一區（或更深一區）的稀有以上目標裝備（該職業與策略穿得了的，由欄位的 `required` 旗標與掉寶表推導），沒穿齊就留在這一區刷。指標一回報每區兩項時間：練過等級段（第一次選這一區的怪到升到該區上界等級）與湊齊目標裝備（同一起點到必要欄位都穿上；最後一區在到達等級目標後繼續到穿齊為止）。給 `bosses: true` 時，主流程量完後再量指標二（`BotRun.bosses`）：機器人逐區到首領所在的地圖（先回城備三倍的藥水），站在原地等首領重生、只打首領與在打自己的小怪（不換地圖；重生計時跨地圖保留，首領出現在快照裡就動手），量到首領第一次掉出該區史詩目標裝備的遊戲時間（起點是到達首領所在地圖）與期間的擊殺與死亡次數。
- 機器人只有一套流程，職業差異放在 `src/data/balance-strategies.ts`（`balanceStrategies`，以職業 id 為鍵，純資料不放函式；新增職業只要補一筆，`classes-content.test.ts` 會擋缺的）：建角配點與升級點數輪替、只用的武器類型、估「打得動」用的輸出（近戰、遠程或主力法術）、出手優先序（`SkillRule`：技能 id 加目標最大 HP、自己 HP、增益或狀態已在的條件，每個決策步由上而下全部試一遍）、補給（HP／MP 藥水數量、獵燼者的箭矢目標與回城門檻）、喝藥門檻與休息門檻（焰語者以 MP 為主）。操作範圍：守爐衛只用基礎近戰加起手技能與入門增益；獵燼者用弓與起手技能、箭少於門檻就回城買箭；焰語者用火矢與 MP 休息；煙行者先隱身再突襲、低血喝藥；耗血重擊、反擊、護盾、召喚不在內。前一區的「先換裝再深入」只算該職業與策略用得了的目標裝備。`runBalanceBot` 要傳 `classId`；給 `untilLevel` 就練到那一級為止（職業「能跑」檢查），回報 `skillsUsed`（各技能出手次數）。
- `src/core/balance.test.ts` 在預設倍率（讀 `rateRules.defaults`）下用固定種子 1–4 取平均，對每區斷言：練過等級段 1–1.5 小時、必要欄位都穿上該區目標裝備 1–1.5 小時（目前等級段三區約 1.13／1.21／1.20 小時、裝備三區約 1.14／1.22／1.31 小時），也斷言機器人強化過裝備且沒有毀損、主流程沒死過；同檔另斷言死亡復原價格（一次一般損失，取各區豁免等級之上的中段等級）約等於該區 5 到 15 分鐘的金幣收入（收入是 bot 量到的 `BotRun.zoneIncome`，單價階梯表 `src/data/death.ts` 的 `pricePerExp`（段起點對齊練功區表）依它定錨，收入或升級經驗改動後重算）、典型玩家 10 級時聲望已超過 `respectedAbove` 且之後只增不減（bot 不打溫馴生物，`MonsterSnapshot.tame` 排除）。機器人死亡後會到祭司復原價格負擔得起的最近一筆紀錄（`restoredCount`、`recoverySpent`、`deathsByZone`）。`src/core/balance-boss.test.ts`（與前者平行跑）同樣種子 1–4，斷言指標二：每個種子每區首領都掉出史詩、四個種子平均 0.25–3 小時（目前三區約 0.6／2.7／0.7 小時，野外深處的種子 2 要打 58 次才掉，平均因此偏高）、每區每個種子至少打倒過首領、死亡次數不超過 3。掉寶讓結果對任何亂數消耗順序的改動很敏感：改了資料或戰鬥規則後，先跑 `npx vitest run src/core/balance.test.ts src/core/balance-boss.test.ts`（各約 3 到 4 分鐘），窗口跑掉就調怪物經驗（等級段）、目標裝備的最低等級與條目比例（裝備時間；比例要留在稀有度的機率帶內）、首領生命與攻擊（機器人打不贏時；首領數值受 `zones-content.test.ts` 的生命 6–10 倍、攻擊高於同區最強一般怪限制），不要先放寬窗口。
- 掉寶機率與稀有度：掉寶條目寫 `{ itemId, ratio?, quantity? }`，不手寫機率；機率 = `min(1, 該道具稀有度的基準機率 × ratio)`（`ratio` 預設 1，`entryChance`，`src/core/loot.ts`），再乘掉寶倍率並封頂於 1，亂數取用順序（條目順序、再金幣兩個）不變。稀有度規則在 `src/data/loot.ts` 的 `rarityRules`：基準機率 普通 0.30、優良 0.05、稀有 0.01、史詩 0.012（首領史詩），允許的機率帶 普通 0.10–1.00、優良 [0.02, 0.10)、稀有 [0.005, 0.02)、史詩 0.006–0.019；`content.test.ts` 驗證每個條目的機率落在自己稀有度的帶內，必掉的雜物（比例大到封頂為 1）一律是普通。史詩只能放在首領的掉寶表（`LootTable.boss: true`，一般怪的掉寶表放了開局丟錯），最大掉寶倍率 50 下史詩條目仍低於 1（0.019 × 50 = 0.95），沒有保底。戰利品雜物（甲殼、獠牙、之角、熔渣核心）標普通、價格由基準價表達；原本機率低於稀有度帶的條目（技能書、非目標裝備）改標稀有，不放寬帶。
- `src/core/balance-classes.test.ts`：四個職業各用種子 1、預設倍率從 1 級練到 15 級，斷言有練完、總時間低於 3 小時（寬鬆上限，目前守爐衛約 1.3、獵燼者約 1.3、焰語者約 1.2、煙行者約 1.3 小時）、策略裡沒條件限制的技能都出過手、獵燼者有回城補箭；守爐衛的按區窗口只看 `balance.test.ts`，職業乘練功區的完整回歸留給同伴階段。
- 機器人休息只在負重正常（`load === 'normal'`）時等：負重超過 45%（heavy）會停止自然回復，在 heavy 時等休息會永遠等不到補血（獵燼者補滿 150 支箭後踩過）。
- 改怪物數值、掉寶表、經驗曲線、商店價目後，先跑 `npx vitest run src/core/content.test.ts src/core/balance.test.ts src/core/balance-boss.test.ts`，再跑 `death.test.ts`、`progression.test.ts`、`town.test.ts`，e2e 的經驗數字（`combat.spec.ts`、`save.spec.ts` 用 `startNearLevelUp` 起在離升級只差一點的存檔）。
- 預設倍率是 10／10／3（ADR 0004）；ADR 0004 的證偽條件目前仍成立：預設經驗倍率仍是 10，平衡目標仍是按練功區量測，`src/data/` 沒有逐項對應天堂的數值或名稱。

## 死亡懲罰與休閒模式

- 規則數值在 `src/data/death.ts`（扣經驗比例 `expLossFraction`、掉裝基準機率 `gearDropChance` 與停留時間 `gearLifetimeMs`、豁免等級 `exemptLevel` 10、三級分級倍率 `grades`、復原規則 `recovery`），計算在 `src/core/death.ts`：經驗損失 = 「目前等級升下一級所需經驗」（在等級上限沿用最後一段）× `expLossFraction` × 分級的經驗倍率（向下取整），不夠扣就降級，屬性與未分配點數不動、HP/MP 依新等級補滿；重生時狀態效果與增益（`buffs`）一併清掉；掉裝機率 = min(1, `gearDropChance` × 分級的掉裝倍率 × 聲望級的掉裝倍率)，抽一件身上裝備掉在死亡格（`gearLifetimeMs` 後消失）。亂數順序固定：死亡前的攻擊兩個，死亡結算「掉不掉」「掉哪件」兩個（休閒模式不取；豁免與安全區倍率為 0 但兩個亂數照取）。
- 死亡分級（`safe`／`normal`／`danger`，倍率 0／0、1／1、2／2）：玩家站在地圖 `safeZone` 內為安全，否則取地圖的 `deathGrade`（預設一般）。分級的唯一來源是 `src/data/zones.ts` 的練功區（近野外與野外深處一般、地城危險），`src/data/world.ts` 的 `withZoneGrades` 在組世界時寫進地圖（區域與地圖不一致就丟例外），城鎮地圖本身標安全；`checkWorld` 只檢查分級合法。死亡當下等級在 `exemptLevel` 以下（含）完全豁免：不扣經驗、不掉裝備、不留復原紀錄。
- 復原紀錄（`src/core/recovery.ts`，狀態在 `CharacterState.recoveryRecords`、`nextRecordId`）：實際損失經驗才留一筆（休閒模式也留），最多 `recovery.maxRecords` 筆（第 4 筆進來丟最舊的），期限 `recovery.durationMs` 以遊戲時間每步長遞減（到期發 `recovery-expired`）。價格 = 向上取整（損失 × 死亡時等級查階梯表 `pricePerExp`（段起點對齊練功區表：5.06／2.58／0.45）的單價），死亡當下算好寫進紀錄，不受倍率與聲望影響。祭司指令 `restore-experience { recordId }`（要站在祭司旁；拒絕原因 `out-of-reach`、`record-not-found`、`insufficient-gold`）扣金幣、把損失加回（不乘經驗倍率、不豁免，升級照 ADR 0003 的 `highestLevel` 規則）、刪紀錄並發 `experience-restored`＋`save-due`。
- 聲望（`src/data/reputation.ts`、`src/core/reputation.ts`，`CharacterState.reputation`）：擊殺依怪物資料的 `reputation` 加減（歸屬與經驗相同，持續傷害與反擊也算；不受經驗、金幣、掉寶倍率影響，休閒模式照常加減），夾在 ±`limit`；超過 `respectedAbove`（500）為受敬重、0 到 500 平凡、負數惡名；跨級發 `reputation-changed`。聲望級影響死亡掉裝倍率（0.5／1／2）、商人購買價（0.9／1／1.2，四捨五入至少 1）與賣出價（1.1／1／0.8，向下取整；強化階仍不計價），倉庫管理員與祭司不受影響，守衛對惡名換 `infamousLine` 但從不攻擊。溫馴生物（`MonsterKind.tame`，聲望 −300，被動）：範圍技能與自動選目標排除，只有明確選中才打；balance-bot 一律不打。祭司指令 `atone`（贖罪，成交發 `reputation-changed`、`atoned`（花費、實際補量、新數值）與 `save-due`，訊息欄顯示新聲望）依最高等級查 `atonePrices`（`src/data/prices.ts`，段起點對齊練功區表：170／430／1,650，約該區每擊殺金幣期望的 4 倍，內容測試守 2 到 8 倍）付金幣補 100 點聲望、最多補到 `respectedAbove`（拒絕原因 `out-of-reach`、`insufficient-gold`、`reputation-maxed`）。
- `highestLevel`（存在存檔的 `character`）記錄到過的最高等級：降級後升回去只在超過它時才給屬性點，`level-up` 事件的 `pointsGained` 反映這點（刻意偏離「每升一級給一點」，見 ADR 0003）。
- 休閒模式是存檔層級的旗標 `casualMode`（指令 `set-casual-mode`，快照 `casualMode`，選項視窗有勾選框）：經驗只扣到該級起點，不降級、不掉裝備。
- `player-died` 事件帶 `grade`（死亡地點的分級）、`recordId`（新復原紀錄編號，沒產生為 null）、`expLost`、`levelBefore`、`levelAfter`、`dropped`（掉落的裝備 `ItemRef`：`itemId`、`name`、`rarity`，沒掉為 null）、`mapId`、`tile`（死亡地點）；死亡後在城鎮出生點重生並發出 `save-due`，訊息欄列出損失（`describeDeathLoss`）。

## 倍率

- 倍率（見 GLOSSARY）是存檔層級的 `rates: { exp, gold, drop }`（指令 `set-rates`，只改給了的項目、立即生效並發出 `save-due`，快照 `rates`）。預設值與範圍（1 到 50，含頭尾；下拉段數 1、2、3、5、10、20、50，存檔裡範圍內但不在段數上的值照樣能讀）在 `src/data/rates.ts`，規則在 `src/core/rates.ts`；範圍外或非有限數字整筆拒絕（`invalid-rate`），建角前不能調。存檔缺倍率或超出範圍會被 `parseSave` 拒絕。
- 擊殺經驗 = `round(基礎經驗 × exp)`；金幣掉落數量 = `round(抽到的數量 × gold)`；掉寶機率（條目與金幣）= `min(1, 基礎機率 × drop)`，亂數取用順序不變；道具條目的基礎機率見「平衡」的「掉寶機率與稀有度」，金幣的基礎機率照掉寶表寫的值。
- 新遊戲預設是 10／10／3，所以測試要斷言基礎數值時：`createGameWithCharacter` 預設把倍率設成全 1（可用 `rates` 選項覆寫）；直接 `createGame` 的資料測試（`town.test.ts`）自己送 `set-rates`；Playwright 先呼叫 `e2e/support.ts` 的 `useBaseRates`（經選項視窗的「全部設為 1」）。選項視窗的倍率下拉在 `src/render/overlay/rates-field.ts`。

## 屬性重置與餘燼精華

- 兩者都是消耗品（`ItemUse` 的 `reset-attributes`、`grant-points`），資料在 `src/data/items.ts`：`attribute-reset`（屬性重置道具，商人賣）與 `ember-essence`（餘燼精華，稀有、`minLevel` 30、只掉在地城怪物、商店不賣）。每顆餘燼精華的點數與每個角色的使用上限在 `growthRules`（`pointsPerEssence`、`essenceLimit`）。
- 使用餘燼精華（`use-item` 與 `use-hotbar` 同一條路，`src/core/abilities.ts`）：先等級（`level-too-low`）、再使用上限（`essence-cap-reached`）；通過才消耗一顆、`unspentPoints` 與 `essenceUsed` 各加一，依序發 `item-used`、`points-gained`（帶 `source`、`points`）、`save-due`。被拒不消耗、不發事件。檢查在 `checkUse`（`src/core/consumables.ts`），`ItemDef.minLevel` 對任何道具都生效。
- 使用屬性重置道具不直接生效：`use-item`／`use-hotbar` 回 `needs-allocation`（不消耗），畫面據此開 `src/render/overlay/reset-window.ts` 的配點彈出層（背包視窗直接呼叫，快捷欄數字鍵經 `tapRejections` 轉給 `overlay.onRejected`）。玩家在彈出層按確認才送指令 `reset-attributes`（`creation`：建角池分配、`extra`：其餘點數分配），關掉或取消不送、不消耗。
- 規則在 `src/core/character.ts`：`checkReset` 的建角池沿用建角檢查（`checkCreationPoints`：要分完、各屬性不超過建角上限），其餘池 = `earnedLevelPoints(highestLevel)` + `essenceUsed × pointsPerEssence`，可以不分完（沒分完的留成 `unspentPoints`），所有屬性不超過硬上限。生效後屬性 = 職業基礎值 + `creation` + `extra`，`essenceUsed` 不變，HP／MP 夾到新上限；消耗一個重置道具並發 `save-due`，被拒（`item-not-found`、`points-sum-mismatch`、`attribute-over-cap`、`insufficient-points`、`over-attribute-cap`、`invalid-points`）不消耗。
- 快照的 `character` 帶 `essenceUsed`、`essenceLimit` 與 `reset`（`ResetPlan`：職業基礎值、建角點數與各屬性建角上限、升級池、精華池、其餘池、硬上限），彈出層與預覽都讀它。
- 重置道具的購買價隨最高等級：商人價目的 `price` 指向 `resetPrices`（`src/data/prices.ts`，段起點對齊練功區表：3,400／8,600／33,000，約該區每擊殺金幣期望（預設金幣倍率）的 80 倍），購買價依最高等級查表（降級不降價），結算與快照的商店價目共用 `stockPrice`，沒有角色時快照顯示第一段；道具基準價 100（賣回 50）。內容測試要求價格表涵蓋每個練功區、落在 40 到 160 倍。

## 強化

- 資料在 `src/data/enhancement.ts`（上限、各類別安全線與每階加成、成功率表、熾燃權重），規則在 `src/core/enhancement.ts`（有效加成、純函式 `previewEnhance`、`safeLevelOf`、`blazeGain`）與 `src/core/enhance.ts`（指令 `enhance` 的結算）。強化卷軸是消耗品，`use: { kind: 'enhance', enhanceClass, blaze? }`；快照的卷軸道具資訊帶 `enhanceClass` 與 `blaze`，`use-item`／`use-hotbar` 回 `needs-target`（不消耗），由 `enhance` 指定目標。
- 指令 `enhance`（`scrollId`、`target`：`{ kind: 'pack', itemId, enhancement? }` 或 `{ kind: 'slot', slot, index? }`）判定順序：`no-scroll`、`no-target`、`not-enhanceable`、`scroll-mismatch`、`max-enhancement`，被拒不消耗卷軸、不取亂數、不發事件。成立後消耗一張卷軸，目標階 = 目前 + 1；目標階不超過安全線（道具的 `safeLevel` 可覆寫類別的安全線）必成功，過線查成功率表。亂數順序固定：先一個「成功與否」（安全線內也取），熾燃成功後再一個「加幾階」（權重抽 1 到 3，夾在上限）；失敗＝毀損，實例從背包或身上移除，衍生數值重算、HP／MP 夾到新上限。
- 每次嘗試後依序發 `enhanced`（`item` 是強化前的實例、`after` 是強化後的階或毀損時的 null、`scroll`、`blaze`、`result`、`place`）與 `save-due`。超重、戰鬥中、隱身中、休閒模式都照常可用，強化不算出手、不解除隱身。普通卷軸商人賣（武器 500、防具 350），普通與熾燃卷軸都從練功區表第二區起的怪物與首領掉；掉率依稀有度基準加條目比例（見「平衡」的「掉寶機率與稀有度」）。

## 城鎮與 NPC

- 安全區（`safeZone`，矩形清單）與 NPC（商人、倉庫管理員、祭司、守衛）都定義在地圖資料（`src/data/town-map.ts`，`parseMap` 的第四個參數）；商人的價目（購買價）寫在他的 NPC 資料裡，賣出價依道具基準價 × `shopRules.sellPriceRatio`。怪物不會進入安全區，玩家在安全區時追擊中的怪物放棄並走回生成點（見「世界、怪物與場景」），安全區內自然回復為 `regenRules.safeZoneMultiplier` 倍。NPC 佔著自己的格子。
- 指令 `interact`（走到旁邊後發出 `npc-interacted`，畫面依身分開商店、倉庫或對話框）、`buy`／`sell`／`deposit`／`withdraw`（要站在對應 NPC 旁邊，成交發出 `transaction` 與 `save-due`）。規則在 `src/core/shop.ts`、`storage.ts`、`town-services.ts`。倉庫不計負重；取出與購買同樣不得超過負重上限；穿在身上的裝備不能賣或存。倉庫有 `storageRules.slotLimit`（80）格（`src/data/storage.ts`：堆疊型道具每種一格、裝備每個實例一格，以道具 id 加強化階區分；存入已有堆疊不占新格；滿了拒絕 `storage-full`），領取每次收固定 `withdrawFee`（50）金幣、不論數量（檢查順序：找不到道具、數量無效、金幣不足 `insufficient-gold`、負重 `overweight`，被拒不扣費；`transaction` 事件的 `gold` 帶手續費），存入免費；手續費不隨金幣倍率與聲望變。快照 `storageInfo` 帶已用格數、上限與手續費。商人價格走單一路徑 `stockPrice`（`src/core/shop.ts`）：價目價（固定值，或依最高等級查的階梯價表，`src/data/prices.ts`）乘聲望購買倍率、四捨五入、至少 1；賣出價 = 基準價 × 賣出比例乘賣出倍率、向下取整，不看強化階；內容測試保證聲望極端組合下買價大於賣價。金幣上限 `shopRules.goldCap`（20 億）：擊殺掉落、撿取與賣出都加到上限為止、多的丟棄。
- 傳送師（`teleporter`）與指令 `teleport { settlementId, source }`（`src/core/teleport.ts`）：來源 `teleporter`（站在傳送師旁，依目的地據點在世界裡的順序查傳送費 `teleportRules.fees`，`src/data/teleport.ts`：150／600／2000）或 `charm`（背包有限時傳送道具，免費、不必靠近傳送師）。判定順序：來源（`out-of-reach`／`item-not-found`）、`settlement-not-found`、`settlement-unvisited`、`already-here`（玩家站的地圖就是那個據點）、`insufficient-gold`；被拒不改狀態。成立後玩家落在目的據點的出生點（清掉路徑、鎖定，怪物依進場規則重生），發 `teleported`（來源地圖、目的據點、花費、來源）與 `save-due`；傳送不算戰鬥，不動自然回復的計時。快照 `settlements` 帶每個據點的 `fee`；世界的據點比價格表多，載入就丟例外。傳送清單視窗見「畫面」。
- 等級任務（`src/data/quests.ts` 的 `quests`、`questRules`，規則在 `src/core/quests.ts`、快照與存檔轉換在 `quest-state.ts`、開局檢查在 `quest-check.ts`）：每筆 `{ id, classId, level, npc, name, text, objective, rewards }`，節點等級 `questRules.nodeLevels`（15、27、41），目標是 `collect`（任務道具 id 與數量）或 `kill`（怪物種類與數量）。任務 NPC 是 NPC 角色 `quest-giver`。指令 `accept-quest`／`report-quest`／`abandon-quest { questId }`，判定順序：接取：任務存在、站在 NPC 旁（`out-of-reach`）、職業（`class-mismatch`）、等級（`level-too-low`）、沒完成過（`quest-done`）、沒有別的進行中任務（`quest-active`）；回報：存在、靠近、進行中（`quest-not-active`）、目標達成（`objective-unmet`）、負重不是滿載（`load-full`，任務保留），成立時消耗背包裡該任務道具（含多撿的）、發獎勵（強化階 0 的實例）；放棄不必靠近，清掉進度與任務道具、之後可重領；被拒不改狀態不發事件。事件 `quest-accepted`／`quest-progress`（current、required、done）／`quest-completed`（rewards）／`quest-abandoned`，每個都接 `save-due`。收集型的進度由背包數量推導（單一真相），擊殺型的計數在 `Session.questLog`，只計進行中的擊殺、達成後不再累計。任務道具（`ItemDef.quest`）視同綁定（`isBound`）、沒有使用效果；它在怪物掉寶表的條目就是收集目標的來源與機率（`rollLoot` 的 `openQuestItems`：不在進行中且未收集夠的任務目標裡就整條略過、不取亂數，在條件內時機率是 `min(1, 基礎 × 掉寶倍率)`，不受稀有度機率帶約束）。快照 `quests`（玩家職業的每個任務：狀態 `locked／available／active／ready／done`、目標、進度、NPC 與獎勵）給畫面，J 視窗與 NPC 對話視窗留給 UI 切片。專屬裝備是獎勵裡有 `classRestriction` 的稀有裝備，規則（稀有、最低等級等於節點、不在掉寶表商店起始配備、數值夾在商店最強款與史詩目標裝備之間）、招牌書「恰由一個任務給、節點不高於學習等級的最高節點」與任務份量窗口（`questRules.killsWindow`）由 `quests-content.test.ts` 的 `questProblems` 守住；節點規則只在「世界裡有等級段從該節點起的練功區」時生效，所以正式的 15、27、41 級任務隨各批練功區落地才開始被要求。招牌書搬家（移除 `interimDrop` 標記與掉寶表條目）留給批次二。
- 限時傳送道具（`ember-waymark` 引路燼符）：綁定（`ItemDef.bound`：不能賣、存、丟，被拒 `item-bound`）、限時（`ItemDef.timed`，期限 `teleportRules.charmDurationMs` 6 遊戲小時）、`use: { kind: 'open-teleport' }`：背包或快捷欄使用不消耗也不改狀態，只發 `teleport-list-opened` 讓畫面開清單；每個職業的新角色起始配備各給一個。限時道具每件各佔一筆背包條目、帶 `remainingMs`（不疊放），`src/core/timed-items.ts` 每個步長扣一個步長、歸零就刪除並發 `timed-item-expired` 與 `save-due`；存檔的背包條目帶 `remainingMs`（非負整數，否則整筆拒絕；載入時超過期限夾回期限、0 丟掉、沒帶算整段期限）；快照背包項目的 `remainingMs`（不是限時道具為 null）。
- 祭司（`priest`）的指令 `restore-experience`、`atone` 見「死亡懲罰與休閒模式」；視窗 `priest-window.ts` 上半贖罪（聲望、價格、按鈕與停用原因）、下半復原紀錄列表（剩餘時間以分鐘顯示）。商人視窗的價格與賣出倍率來自快照的 `stock[].price`、`sellFactor`。
- 視窗（`src/render/overlay/` 的 shop／storage／dialogue）由 `mountOverlay` 回傳的 `onEvent` 打開，場景以 `tapEvents` 把事件轉給它；NPC 走遠（快照 `inReach` 變 false）就自動關閉。

## 負重、飽食度與食物

- 負重四階（`src/core/encumbrance.ts`，門檻在 `encumbranceRules`）：正常、偏重（超過 45%）、超重（超過 80%）、滿載（達 100% 以上）；效果累計。偏重起停止自然回復；超重起攻擊與技能（含快捷欄、點擊怪物、自動追擊）被拒為 `overloaded`（在 `attack` 指令與 `checkCasting` 最前面，不消耗 MP、冷卻、箭矢），移動、用藥、進食、回城、丟棄、賣出、存入、強化、重置照常；滿載起撿取物品、買入、領取被拒（`overweight`，撿金幣照常）。`encumbrance-changed` 帶 `from` 與 `load`；跨進超重時進行中的攻擊鎖定與待施放技能中止。上限只由力量決定，下降時道具不丟。
- 飽食度（`src/data/satiety.ts`、`src/core/satiety.ts`，`CharacterState.satiety`）：新角色 1000，遊戲時間每 3000 毫秒掉 1 點（只在 `advance` 推進時累積，載入不補扣，不受倍率影響），降到 0 停住；低於 150 停止 HP／MP 自然回復（與負重是兩道獨立的閘），往下越過時發一次 `satiety-low`。食物是 `use: { kind: 'eat', satiety }` 的消耗品（爐邊麵餅 300、煙燻肉乾 600、野味肉塊 250；商人賣前兩者、野狼與野豬掉肉、新角色附 3 份麵餅），已滿拒絕 `satiety-full` 不消耗，`item-used` 事件帶實際恢復量；死亡重生時低於門檻補到 220。快照角色帶 `satietyMax`、`satietyLow`。

## 快捷欄、技能與消耗品

- 技能（`src/data/skills.ts`：重擊類 `strike`（`onHit` 可附命中狀態，如爐震的暈眩）、增益類 `buff`；四個職業共 33 個技能，招牌技能書暫放在怪物掉寶，道具的 `interimDrop` 標記它們，等級任務階段移除）要先學會才能放上快捷欄與使用；消耗品的效果寫在道具資料的 `use`（`restore` 回復 HP／MP、`return-to-town` 回城、`reset-attributes` 與 `grant-points` 見「屬性重置與餘燼精華」、`learn-skill` 見下）。新角色的起始配備與預設快捷欄是職業資料的 `starterKit`（型別在 `src/data/starter-kit.ts`），建角時才發：`gold`、`items`（進背包）、`equipped`（建角時直接穿上的道具 id）、`ammo`（起始彈藥，直接放進彈藥欄）、`hotbar`；`createSession` 會對每個職業預演一次起始配備，穿不上就在啟動時丟錯。
- 技能學習（`src/core/learning.ts`）：職業資料的 `skills` 清單列出該職業的技能（技能 id、`minLevel` 最低學習等級、`starter` 起手技能旗標；依階數排列，起手技能在前、等級不遞減），同一個技能在不同職業可以有不同的最低學習等級。起手技能（每職業兩個）建角時直接學會，其餘靠技能書（道具 `use: { kind: 'learn-skill', skillId }`，書與技能一對一，商人賣或怪物掉）。使用技能書（`use-item`／`use-hotbar`，與其他消耗品同一條路）的判定順序：職業沒有這個技能（`class-not-allowed`）、等級低於該職業的最低學習等級（`level-too-low`）、已學過（`already-learned`）；通過才消耗書、加入已學技能、依序發 `item-used`、`skill-learned`、`save-due`，被拒不消耗。`set-hotbar` 放沒學會的技能回 `not-learned`；降級與重置屬性都不影響已學技能。快照：`skills` 是已學技能與冷卻，`classSkills` 是職業全部技能的最低學習等級、狀態（`learnable`／`level-too-low`／`already-learned`）與書的來源（`shop`／`drop`，開局依商人價目與掉寶表算出），背包的書條目帶 `learn`；技能視窗（K）分已學與未學兩區（主動技能），被動技能另列一區（`ClassSkillSnapshot.passive`）：學會的列說明、沒學的灰顯並列最低等級與來源，都沒有設到快捷欄的按鈕。`createSession` 的 `checkLearningData` 檢查技能清單、技能書與起始配備（快捷欄只能放起手技能）引用的技能都存在。
- 快捷欄 8 格（`hotbarSize`），指令的 `slot` 從 0 起算、畫面與數字鍵 1–8 從 1 起算。指令 `set-hotbar`（`entry` 為 `null` 清空）、`use-hotbar`、`use-item`（背包視窗的「使用」）、`return-to-town`（從背包找一張回城卷軸，與 `use-item` 同一條路）。被拒的原因（`on-cooldown`、`not-enough-mp`、`no-target-in-range`、`item-not-found`……）由數字鍵處理器顯示在訊息欄。
- 射程、視線與範圍（`src/core/firing.ts`、`area.ts`、`sight.ts`、`pursuit.ts`）：距離一律用切比雪夫距離；視線用 Bresenham 取兩格之間的格線，遇到「擋視線」格（地形表 `blocksSight`：建築擋、水面不擋，與可通行分開）就看不到。出手檢查是 `checkFire` 一個共用函式（普通攻擊與重擊類技能都走它），依序檢查武器類型（`requiresWeapon`，`weapon-mismatch`；不瞄準的增益技能如回燼反擊也要先過這一關）、彈藥（`no-ammo`）、目標與射程（`no-target-in-range`）、視線（`no-line-of-sight`）；冷卻與 MP 由 `useSkill` 先檢查。射程：技能的 `range` 沒給就用手上武器的射程（武器類型預設，個別武器可覆寫；徒手與近戰為 1，射程 1 要相鄰）。玩家選中遠處目標時，近戰走到相鄰，遠程沿尋路走到路徑上第一個「射程內且有視線」的格子再出手，路徑上沒有這樣的格子就中斷追擊（`attack-stopped`、`out-of-range`）。對已選中的遠處目標下技能也一樣：射程外但走得到就先接受指令（`Session.pendingSkill`，不存檔，不扣 MP、箭與冷卻），由 `pursue` 用技能的射程走過去，到了才施放（此時再檢查一次，放不出來就發 `attack-stopped` 帶拒絕原因）；走不到才回 `out-of-range`，沒選目標仍是 `no-target-in-range`；換行動目標的指令（移動、攻擊、撿取、互動）會清掉等著施放的技能。普通攻擊與重擊類技能依手上武器的傷害類別選近戰或遠程那一組；遠程武器出手的 `attack` 事件帶 `ranged: true`，傷害即時結算，飛行動畫由畫面自己畫。技能的目標形狀（`shape`：`single`、`line`、`target-circle`、`self-circle`，含單次最大目標數）由純函式 `affectedMonsters` 算出受影響的怪物（敵對、活著、不在安全區；超過上限依到中心的距離再依怪物 id 截斷，各目標依此順序各自判命中與傷害；畫面預覽範圍也呼叫它）；中心要通過視線，爆炸本身不被牆擋；被動怪被打到轉為追擊。彈藥只在出手成功後扣（命中與否都扣，`ammoCost` 支，吃彈藥的武器預設 1；重擊類的 `shots` 是連射支數（多重射擊：一支一輪、各自判命中與傷害，亂數依序取，怪物先死剩下的不射，彈藥預設耗 `shots` 支一次扣清），沒彈藥時不會退成空手射擊），發出 `ammo-spent`（剩餘）；剩餘數量剛降到 `ammoRules.lowThreshold`（20）以下那一次另發 `ammo-low`；出手不另發 `save-due`（靠 30 秒自動存檔）。沒彈藥時 `attack` 指令被拒，追擊中箭用完則清掉目標並發 `attack-stopped`（`no-ammo`）。箭的追加傷害（`ammo.damage`）併入遠程傷害。
- 冷卻與生效中的增益只存在模擬裡、不存檔（重新載入視同結束）；快捷欄配置存在存檔的 `hotbar`。增益併入衍生數值（`src/core/skills.ts` 的 `buffedBonuses`），快照的 `derived` 與背包的穿戴比較都含增益。裝備可加成的鍵（`bonusKeys`）含 `hpMax`、`mpMax`：穿脫裝備後目前 HP／MP 夾到新上限（穿上不補血）。
- 回城（`returned-to-town`＋`save-due`）與死亡重生共用 `moveToTown`：不在城鎮那張地圖時切換到城鎮（`enterMap`），已在城鎮時只是回到出生點。用藥不算戰鬥（不延後自然回復），技能出手才算。

## 狀態效果與受擊結算

- 狀態資料（種類、強度、結束時間）掛在玩家（`Session.playerStatus`）與怪物（`MonsterState.status`）上，規則在 `src/core/status.ts`，種類與規則數值（保護時間 3 秒、持續傷害每秒、成功率 5%–95%、減速上限 80%、魔法抗性階梯與減免上限 60%）在 `src/data/status.ts`。種類：暈眩、束縛、冰凍、睡眠（四者「無法行動」，同屬控制類）、減速、沉默、持續傷害，另有護盾（強度 = 剩餘吸收量）。同種重複施放只取較強的強度、結束時間刷新、不疊層；控制類結束（含睡眠被傷害叫醒）後 3 秒內掛不上任何控制類。持續時間、吸收量與成功率都不隨倍率縮放，狀態不存檔（載入視同結束，玩家死亡時清掉，怪物重生是乾淨的）。
- 技能 `kind`：`status`（`target` 為 `enemy` 或 `self`；成功率 = `successPercent` − 目標魔法抗性的階梯減免 − 怪物資料 `statusResist` 對該狀態的修正，夾在 5%–95%；`statusImmune` 免疫的不取亂數）、`shield`（吸收量 = 固定值 + 最大 HP 百分比，無條件捨去；重施取剩餘量與新值較大者、時間刷新）。`spell: true` 的技能被沉默擋住（`silenced`），任何技能被控制時都被拒（`controlled`）。對敵人的狀態技能與重擊類共用 `checkFire` 與範圍規則，彈藥預設不扣（技能自己給 `ammoCost` 才扣）。彈藥、被動與重擊的 `onHit`（狀態、機率、持續時間、強度）在命中且怪物沒死時施加，機率當基礎成功率，和狀態技能走同一條公式（扣魔法抗性減免與該狀態的 `statusResist`，夾 5%–95%；免疫不取亂數；重複被控保護照常）。
- 怪物行動：無法行動的怪物不移動、不攻擊，出手計時每步順延（結束後補完剩餘間隔）；減速依強度拉長移動與出手間隔；沉默的怪物仍近戰；任何傷害（含持續傷害）解除睡眠，暈眩被打不解除；持續傷害打死的怪物照常給經驗與掉寶。玩家被控制時不走路、不追擊、不自動普攻；減速從含裝備與增益的 `attackSpeed`、`moveSpeed` 扣百分比（與攻速加成同一組衍生數值鍵）。
- 受擊結算 `settleHit`（`src/core/hit.ts`，同伴階段可重用）：順序命中、迴避、反應（反擊）、固定防禦、百分比減傷、護盾吸收，扣 HP 由呼叫端做。亂數順序：命中、傷害浮動（物理攻擊一律取）、反應是否觸發（每個符合條件的反應各取一個，第一個觸發的生效）、反擊傷害（必中，只取傷害浮動）；沒有符合條件的反應、沒打到、不是近戰、魔法傷害時後兩個不取，魔法傷害完全不取亂數。魔法傷害（含持續傷害）不吃防禦、不判迴避，其餘照走；魔法傷害公式見「技能種類、隱身與怪物遠程施法」。百分比減傷是衍生數值 `damageReduction`，在 `deriveStats` 夾在 `defenseRules.damageReductionCap`（50）。受傷（減傷後傷害大於 0）就叫醒睡著的玩家，即使護盾吸收完；耗 HP 的損耗不走這條，所以不被護盾吸收也不叫醒。
- 反應效果 `reaction`（增益的欄位，被動技能也能給，見「技能種類、隱身與怪物遠程施法」）：被近戰攻擊命中前依機率迴避並反擊，條件可帶 `hpBelow`（HP 比例低於）與 `weaponTypes`（徒手不符合）；反擊傷害是玩家近戰傷害乘 `counterMultiplier`，不耗 MP，打死怪物照常結算；一次受擊最多一次，持續傷害等非近戰攻擊不觸發。
- 事件：`status-applied`、`status-ended`、`shield-absorbed`、`counter-struck`；快照有 `statuses`（玩家）、`shield` 與每隻怪物的 `statuses`。畫面怎麼呈現見「畫面」一節的「戰鬥畫面」。
- 測試：`status-monsters.test.ts`（怪物側）、`status-player.test.ts`（玩家側，用 `target: 'self'` 的測試技能把狀態掛在玩家身上）、`defense.test.ts`（減傷、護盾、反擊、資料檢查），測試技能在 `test-support.ts` 的 `statusSkillIds`。

## 技能種類、隱身與怪物遠程施法

- 技能 `effect.kind` 新增：`magic-damage`（`power`）、`heal`、`mp-restore`、`stealth`（`durationMs`、可選 `onBreak` 增益）、`dash`（`distance`）、`passive`；共通欄位 `tier`（只供顯示與資料檢查，威力在 `effect`）、`hpCost`、`hpDamageRatio`、`castMs`、`statusBonus`。增益的固定欄位改成通用的 `bonuses`（任何衍生數值鍵）加 `attributes`（暫時屬性點：先加進基礎屬性再查門檻，不存檔、沒有上限、不產生未分配點數）。資料檢查在 `src/core/skill-data.ts`，開局不合就丟例外。
- 魔法傷害 = round((`power` + 角色魔法傷害) × (1 ± `magicRules.variation`) × (100 − 魔法抗性減免) / 100)，最小 1，只取一個浮動亂數，必中、不吃防禦與迴避，範圍技能每個目標各取一次（順序同範圍規則）；結算走 `resolveIncoming`，所以百分比減傷與護盾都有效。回復量 = `amount` + 智力階梯的魔法傷害（不含裝備、不取亂數，不吃魔法抗性）。
- 耗 HP：成功施放才扣，扣量 = 固定值 + 最大 HP 百分比；HP ≤ 耗量時拒絕（`not-enough-hp`），不致死、不被護盾吸收、不叫醒睡眠（睡眠中本來就不能施放）、不解除隱身。`hpDamageRatio` 把耗掉的 HP 乘係數當固定傷害加進物理出手。`castMs` 期間再出任何手都被拒（`casting`），同時把下一次普攻往後推；沉默只擋 `spell: true`。
- 隱身（`stealth` 狀態，`stealthRules.detectRange` = 1）：閒置的怪物只在貼身（切比雪夫距離 ≤ 1）時發現玩家，追擊中的怪物在玩家隱身且距離 > 1 時放棄鎖定（`returning`），已鎖定而且相鄰的不放棄；怪物資料 `seesThroughStealth`（石像）不受影響。玩家出手攻擊（含對敵人的狀態技能）或受到傷害（減傷後 > 0）解除，解除時觸發該技能的 `onBreak` 增益（`statusBonus` 的條件加成先讀再解除，所以突襲吃得到倍率）；移動、用藥、耗 HP、時間到期不觸發 `onBreak`。
- 位移 `dash`：需要已鎖定的目標，朝它走最多 `distance` 格，遇牆、水、被占的格子（怪物、NPC）或斜角穿牆就停在前一格；沒移動就不發 `dashed`，不解除隱身。
- 被動技能（`src/core/passives.ts`）：學會就生效，不能放快捷欄（`passive-skill`），載入存檔時快捷欄裡的被動清成空格。效果：條件（`hpBelow`、`weaponTypes`）下的 `bonuses`、反應機率加成、物理傷害加成百分比（`damagePercent`）、命中附帶狀態（`onHit`，與彈藥同形、同一個資料檢查）、雙倍傷害機率。亂數順序：命中、傷害浮動、被動附帶狀態（免疫不取）、雙倍傷害、彈藥附帶狀態；沒有對應被動時一個都不多取。
- 怪物遠程與法術（`src/core/monster-spells.ts`、`monster-ai.ts`）：`MonsterKind.range` > 1 是遠程，追擊時走到射程內且看得到就停下出手（事件帶 `ranged`，不算近戰所以不觸發反擊）；`spells` 內嵌 `SkillDef`（不放進 `skills` 表，因為那張表每個技能都要屬於職業且有美術），出手時間到時依序各抽一次 `chance`，第一個成功的施放（冷卻 `cooldownMs`、沉默擋 `spell`、射程與視線與玩家同規則）；怪物法術支援物理重擊（`strike`，走命中、迴避與防禦，傷害乘 `damageMultiplier`，不觸發反擊）、魔法傷害（走魔法抗性、必中、不吃防禦）與對敵人的狀態，狀態成功率用玩家的魔法抗性判；`skill.shape` 用玩家同一套目標形狀（`area.ts` 的 `membersOf` 選對象、`areaTiles` 給預警格子），自身圓可省略 `range`（用半徑）。敵方目標只有玩家（`enemyTargets`，同伴階段在這裡加；範圍內各自獨立判定、先玩家再同伴依 id、單次上限依距離再 id 截斷），其他怪物不被波及、安全區內不計入，範圍的中心是開始施放時鎖定的目標所在格、不改鎖定。`skill.castMs` 是前搖（預設 0 立刻結算）：開始發 `monster-spell-started`（形狀、中心、預警格子、`castMs`）、`MonsterSnapshot.casting` 帶同樣的格子與剩餘毫秒，期間怪物原地不動，被暈眩類控制、被沉默（只擋 `spell`）或放棄追擊（玩家進安全區等）就取消（冷卻不退），時間到才依「當時」位置用同一個形狀重選目標，結算發單一 `monster-spell`（`targets` 列實際受影響的目標與傷害，傷害另有 `attack` 事件）；前搖與冷卻都不存檔。`magma-imp` 會吐熔火彈，`cinder-spitter`（灼喉蜥）是野外深處的遠程怪，熔鐵巨像（地城首領）有 2 秒前搖的自身圓大範圍魔法技能「熔鐵崩震」與貼身的物理「鐵足踐踏」；第一、二區首領只近戰（內容測試 `zones-content.test.ts` 依區序規定第三區以後的首領範圍技能）。
- 事件：`recovered`、`dashed`、`monster-spell`，`attack` 多 `magic`、`ranged` 旗標；新的拒絕理由 `not-enough-hp`、`casting`、`passive-skill` 在 `labels.ts` 的 `rejectMessages` 有中文。
- 測試：`magic.test.ts`、`stealth.test.ts`（含位移）、`hp-cost.test.ts`、`passives.test.ts`、`monster-ranged.test.ts`、`skill-data.test.ts`；測試技能在 `test-support.ts` 的 `spellSkillIds`（被動不在內，要個別學）。四個職業的正式技能資料、技能書來源與 UI 不在這個切片。

## 世界、怪物與場景

- 世界資料在 `src/data/world.ts`：`{ maps, start, town }`，三張地圖（`town` 城鎮、`field` 野外、`dungeon` 地城，各自一個 `*-map.ts`）。`createGame` 建立時以 `checkWorld` 檢查：起點與城鎮存在、每個切換點的目標地圖存在、落腳點走得到且本身不是切換點（避免來回彈跳）、每張地圖的生成點引用的怪物種類都存在；不合就丟例外。`Game.world` 是整份地圖資料，目前所在的是 `world.maps[snapshot().mapId]`。
- 場景切換點（`Portal`，地圖資料 `parseMap` 的 layout `portals`）：玩家走上那一格就換到目標地圖的落腳點、清掉路徑與所有鎖定目標，發出 `map-changed`（帶新地圖名稱）。怪物只存在於目前的地圖，進場時依生成點重新生成（排隊中的重生作廢）；地上的道具各留在掉落的那張地圖，照自己的計時消失，快照只列目前地圖的。
- 怪物種類（`src/data/monsters.ts`，型別是一般怪 `OrdinaryMonsterKind` 與首領 `BossMonsterKind` 的聯集，用 `boss` 欄位區分；一般怪的 `leashRange`／`respawnMs`／`statusImmune`／`seesThroughStealth` 在根上、首領的在 `boss` 欄位裡，核心一律經 `monsters.ts` 的 `leashRangeOf`／`statusImmuneOf`／`seesThroughStealthOf` 讀）有 `magicResist`（魔法抗性，與玩家同尺度）、可選的 `statusResist`／`statusImmune`（見「狀態效果與受擊結算」），以及 `behaviour`（`passive` 被動、`aggressive` 主動）、`sightRange`（主動怪看到玩家的距離，被動怪填 0）、`leashRange`（追擊時離生成點多遠就放棄）、`respawnMs`。行為邏輯在 `src/core/monster-ai.ts`：idle 的主動怪在玩家進入視野且不在安全區時開始追；追擊中離生成點超過 `leashRange` 或玩家進了安全區就放棄（`returning`）：走回生成點、路上不理會玩家、到了補滿 HP 回到 idle。`returning` 的怪被打不會重新鎖定。
- 重生：被擊殺的一般怪物排進重生佇列（首領不走佇列，見下一條；離開地圖時佇列作廢），`respawnMs` 後在生成點（被占住就找 `monsterRules.respawnSearchRadius` 內最近的空格）以同一個 id 回來，發出 `monster-respawned`；附近都沒有空格就下一步再試。怪物 id = 生成點序號 + 1，每張地圖各自編號（一般生成點在前，首領生成點接在後面），畫面換地圖時要清掉怪物精靈。
- 首領（見 GLOSSARY「首領」，練功區表的 `boss`）：怪物種類帶 `boss` 欄位 `BossTraits`（`respawnMs` 重生間隔、`leashRange` 追擊範圍、`seesThroughStealth` 看穿隱身、`statusImmune` 免疫的有害狀態，三隻都免疫暈眩、束縛、冰凍、睡眠＝無法行動類，不免疫沉默與嘲諷、減速與持續傷害照吃），重生間隔第一區 8 分鐘、每區加 1 分鐘（8／9／10 分鐘），追擊範圍至少是同區最大一般怪的 1.5 倍；生成點不再放在 `monsterSpawns`，而是地圖 layout 的 `bossSpawns`（`BossSpawn { id, kind, at }`，`id` 世界唯一、穩定，存檔以它為鍵；`parseMap` 擋在安全區內的首領生成點），首領的怪物 id 排在一般生成點之後。`createGame` 的 `checkWorld` 另做生成點檢查（`world-check-spawns.ts`，路徑距離用 `world-paths.ts`）：首領生成點 id 不重複、種類有 `boss` 欄位、一般生成點不放首領種類；每個生成點在可通行格、不在安全區、從入口走得到、屬於所在區（一般怪屬淺處、深處或溫馴清單，首領是該區的首領）；同地圖生成點彼此至少 `monsterRules.minSpawnSpacing`（3）格（棋盤距離）；每區恰一個首領生成點，離入口的路徑距離比同區同地圖所有一般生成點都遠，淺處怪生成點都比深處怪近。重生計時是遊戲時鐘上的時間點（`Session.bossRespawnAt`，生成點 id 對時間點，`src/core/bosses.ts`）：擊殺時設定並發出 `boss-killed`（帶重生間隔）與 `save-due`，不隨倍率縮放、不因換地圖或死亡重置、倒數期間時間照走，進入有首領的地圖時已到期的首領以滿 HP 在原位生成、未到期的不生成，目前地圖上到期時由 `respawnBossesDue` 在生成點（被占住找附近空格）讓它回來。追擊離生成點超過 `leashRange` 就放棄走回去、回到生成點補滿 HP；快照 `Snapshot.bosses`（`BossSnapshot`：id、種類、名稱、地圖、`available`／`respawning` 與剩餘毫秒）給畫面用，`MonsterSnapshot.boss` 標示是不是首領；畫面放大倍數在 `src/data/art.ts` 的 `monsterScale`（首領 2 倍）。首領是被動的、生命 6 到 10 倍（地城的熔鐵巨像為了讓守爐衛打得贏壓在下限 2520，防禦只有 4）、經驗 5 倍以上、攻擊更高，掉寶表標 `boss: true`（金幣機率 1 且數量遠高於一般怪、該區的史詩目標裝備比例 1.5 即 0.018、可含該區稀有目標裝備、第二區起的首領含強化卷軸）。首領的狀態一行字與範圍預警見「畫面」；balance-bot 的主流程不打首領，指標二另在主流程之後逐區挑戰（見「平衡」）。
- 畫面：`WorldScene` 偵測到快照的 `mapId` 變了就用 `MapLayer` 重畫地面、建築與切換點（發光菱形加「→ 目的地」標籤），重建 NPC、清怪物精靈、重設鏡頭範圍；怪物的圖依種類（`monsterArt`），主動怪腳下多一圈紅圈、選中時名稱偏紅。

## 畫面

內部解析度 960×540，整數倍放大（`pixelArt`）；地塊 64×32 菱形；物件依 `x + y` 排深度；底部面板高 96 px。

- 配點畫面共用 `src/render/overlay/allocator.ts`（建角畫面與角色資訊視窗）與 `stat-preview.ts`（十三項衍生數值清單 `createStatList`、門檻提示 `createThresholdHint`）：預覽一律呼叫核心的 `deriveStats`，「再 N 點：近戰傷害…」的門檻由核心純函式 `nextThreshold(屬性, 值, 職業)`（`src/core/stats.ts`）給出，畫面不讀斷點表、不重寫公式；累計加成不變的斷點不算門檻，沒有下一個門檻時顯示「已沒有更高的門檻」。
- 建角指令是 `create-character { name, classId, points }`（檢查順序名稱、職業 `unknown-class`、配點；沒有換職業的路徑，職業資料表是 `findClass` 查的，只認自己的鍵）。建角畫面分三步（名稱、職業、配點，每步可退回上一步，退回再前進時同職業的配點保留）：職業步左邊清單是名稱加定位，右邊詳情有基礎屬性、HP／MP 成長評級（和所有職業的最高級成長比）、可用武器、可穿防具、起手技能、簡介與標籤（`class-picker.ts`）；配點步讀該職業的建角點數與各屬性建角上限；角色資訊視窗列名稱、職業、等級、經驗、HP／MP、「餘燼精華 已用／上限」、負重、五項屬性、十三項衍生數值與「未分配點數」，有點數時可預覽並確認；被拒原因（`rejectMessages`，`src/render/overlay/labels.ts`）顯示在視窗訊息欄或場景訊息欄。
- 重置彈出層（`reset-window.ts`）比照建角畫面：屬性預覽、十三項衍生數值與門檻提示都有，剩餘量分成「建角點數」「升級點數」「餘燼精華點數」三個顯示（升級池與精華池在核心裡合成「其餘點數」，畫面分配時先扣升級池）；測試識別都帶 `reset-` 前綴，才不會和同時開著的角色視窗撞名。
- 倍率下拉的段數讀 `rateRules.steps`；舊版存檔的說明、保留確認與匯入被拒的版本不符訊息見「存檔」。
- 強化視窗（`enhance-window.ts`）：背包的「使用」或快捷欄按強化卷軸，核心回 `needs-target`（不消耗）時開啟（背包視窗直接呼叫 `openEnhance`，快捷欄數字鍵經 `tapRejections` 轉成 `overlay.onRejected(reason, command)`，由 `scrollOf` 從指令找出卷軸）。列出該卷軸能強化的裝備（身上與背包，背包同階同名合成一列），每列「+N 名稱 → +N+1」、成功率與「（安全）」，已到上限的灰顯並寫原因；成功率、安全與否與拒絕原因全取核心匯出的 `previewEnhance`，規則資料經 `Game.enhancementRules` 給畫面。安全線內單擊「強化」直接送 `enhance`；過線先彈 `confirm-dialog.ts` 的確認（沿用建角畫面的 `.scrim` 遮罩，寫明成功率與「失敗會毀損」，取消不送指令）。結果由 `overlay.onEvent` 收到的 `enhanced` 事件用 `describeEvent` 顯示在視窗訊息行（成功綠、毀損紅），同時進訊息欄；卷軸用完視窗自己關閉，目標與卷軸數依快照即時更新。
- 背包視窗：裝備欄與清單顯示「+N 名稱」、含強化的有效加成、下一階成功率（`enhance-info.ts` 的 `itemDetails`，兩處共用）、等級不足寫明最低等級（`level-requirement`）、強化卷軸寫明可強化類別、安全線與熾燃加幾階（`scroll-info`）；丟棄與賣出強化階大於 0 的裝備前彈 `confirm-dialog.ts` 的確認。測試識別：`enhance-target`（`data-selected`）、`enhance-scrolls`、`enhance-message`、`item-bonuses`、`item-next-step`。
- 強化成功與毀損在角色身上冒浮動文字（`強化成功 +N`、`毀損！`）。`window.__ember.hud().floats` 回報最近 50 則浮動文字（Phaser 畫的，DOM 看不到，E2E 靠它）。

- 背包視窗的裝備欄是人形排列（`equipment-doll.ts`）：十格（戒指兩格）加彈藥欄，各格位置在檔內的 `placements` 表（欄位 id 對網格欄列，戒指加格號），欄位本身仍來自 `Game.equipmentSlots`；手上是雙手武器時（查 `Game.weaponTypes` 的握法）副手格顯示「雙手武器占用」且沒有卸下鈕。測試識別 `slot-<欄位 id>`（戒指 `slot-ring-0`、`slot-ring-1`）。穿卸一律走 `equip`／`unequip` 指令。

## 世界畫面

- 傳送清單視窗（`src/render/overlay/teleport-window.ts`）兩個入口共用同一個內容（`teleportBody`）：傳送師的對話視窗（`createTeleporterWindow`，站在傳送師旁才開著）與限時傳送道具（核心發 `teleport-list-opened`，`overlay.onEvent` 開 `createCharmTeleportWindow`，不必靠近傳送師，標題顯示剩餘分鐘，傳送成功或道具到期就關）。列出快照 `settlements` 裡到訪過的據點與費用（道具來源寫「免費」），目前所在的據點灰顯並寫「目前所在」，傳送師來源金幣不足的列價格標警示、寫「還差 N 金幣」並停用按鈕；沒有別的到訪據點（正式世界目前只有一個）時整份清單換成空狀態文字。測試識別 `teleport-option`（`data-settlement-id`）、`teleport-price`、`teleport-short`、`teleport-here`、`teleport-empty`。
- 任務 NPC 的對話視窗（`quest-window.ts`）依快照 `quests` 的狀態出現按鈕：可接取→接取、進行中→放棄、可回報→回報與放棄，等級不足只寫需要的等級；每個任務列目標、進度與獎勵。任務紀錄視窗（`quest-log-window.ts`，J）列進行中的任務與進度、已完成的任務名稱。兩處的放棄都先彈 `confirm-dialog.ts` 的確認（`quest-parts.ts` 的 `abandonButton`）。被拒原因由 `rejectMessages` 顯示在視窗訊息行。背包清單用 `item-parts.ts` 的 `itemTags` 標示綁定、任務道具（不能賣、不能存、不能丟）與限時道具的剩餘分鐘。
- 首領狀態一行字（`boss-line.ts`）在畫面上緣正中央，只列快照 `bosses` 裡屬於目前地圖的首領（在場，或 N 分鐘後再現，進位），其他地圖不顯示；怪物範圍施法的前搖預警（`cast-warning.ts`）每幀照快照 `MonsterSnapshot.casting.tiles` 在地面畫紅色菱形，結算或取消後 `casting` 變 null 就消失，`monster-spell-started` 只用來累計次數。`window.__ember.hud()` 多 `boss`（那一行字）與 `warning`（`tiles` 目前畫著的格子、`started` 開始過幾次前搖）。
- 訊息欄的新事件文字都在 `messages.ts` 的 `describeEvent`（`messages.test.ts` 對字面文字斷言），新拒絕原因在 `labels.ts` 的 `rejectMessages`。
- E2E 的世界情境：正式世界目前只有一個據點、沒有正式任務，所以開發／測試模式下網址帶 `?scenario=<名稱>` 會把世界、道具與任務換成 `src/dev-scenarios.ts` 的情境（`towns`：爐火鎮東邊大路盡頭多一個據點餘燼渡、爐火鎮多任務 NPC 長老與守爐衛的兩個任務，飛蛾鱗粉在情境裡是任務道具）；正式建置不含它（`import.meta.env.DEV` 擋掉，建置後 `dist` 找不到情境的字串）。`e2e/support.ts` 的 `loadSave(page, save, scenario?)` 寫入存檔並載入、`wardenSave` 是存檔 fixture。首領與傳送的 E2E 直接用正式世界（`boss.spec.ts`、`teleport.spec.ts`），任務與第二據點用情境（`quests.spec.ts`、`teleport.spec.ts` 的 towns 一組）。

## 戰鬥畫面

- 狀態圖示列（`status-bar.ts`）貼在底部面板上緣左側：玩家身上每種狀態一枚「名稱 剩餘秒數」（護盾另帶剩餘吸收量），底色依類別（`statusColors`）；用文字不用圖，不引進第二個美術來源。護盾也疊在 HP 條上緣，HP 文字後接「（護盾 N）」；怪物身上有狀態時整隻染色（`monsterStatusTints`）。
- 箭數（`ammo-display.ts`）在快捷欄標題列右側：只有手上武器的類型吃彈藥（查 `Game.weaponTypes`）時出現，少於 `ammoRules.lowThreshold` 或沒箭用警示色；換成不吃彈藥的武器就不顯示，箭仍留在彈藥欄。
- 浮動文字：反擊成功（`counter-struck`）、護盾吸收（`shield-absorbed`）。飛行動畫（`projectile.ts`）由畫面自己畫：`attack` 事件帶 `magic` 畫法術球、帶 `ranged` 畫箭，從出手的一方飛到被打的格子。
- 範圍預覽（`skill-preview.ts`）：滑鼠停在快捷欄的範圍技能（技能資料有 `shape`）上時，畫出圓形的格子或直線，受影響的怪物腳下加圈；誰會被打到由核心的 `affectedMonsters` 算，畫面不重寫範圍規則。
- E2E 觀察入口：`window.__ember.hud()`（`HudReport`：圖示列文字、HP 文字、箭數、畫過的飛行動畫數、預覽的怪物 id）與 `clientPointOfHotbarSlot(index)`（把滑鼠移到快捷欄某格）；這些內容是 Phaser 畫的、DOM 看不到，所以走場景的報告。

## 音效與靜音

- 播放只在畫面層（`src/render/audio/`）：`cues.ts` 把核心事件對到音效（玩家打中 `hit`、被打中 `hurt`、升級 `level-up`、撿金幣 `coin`、稀有度達 `lootRules.notableRarity` 的道具掉落 `rare-drop`、史詩道具掉落 `epic-drop`（比稀有更厚重的鐘聲，判定在 `notable.ts` 的 `epicDrop`）、死亡 `death`；未命中不出聲），`sound-player.ts` 用 Phaser 的 sound manager 播放並管理背景音樂，核心不碰音訊。檔名與音量在 `src/data/audio.ts`，檔案放 `public/audio/`。
- 所有音訊是 CC0，來源、作者、授權與取得日期記在 `docs/assets.md`；新增或替換素材要在那裡補一列，授權確認不了就不放進 repo。
- 靜音是存檔層級的 `muted`（指令 `set-muted`，快照 `muted`，變更時發出 `save-due`；建角前也能下，因為建角畫面就有音樂）。選項視窗有勾選框，`M` 鍵切換；場景每幀把快照的 `muted` 套到 sound manager，靜音時音效不播、輸出歸零。
- 瀏覽器自動播放限制：背景音樂在第一次點擊或按鍵之後才開始，環境還沒解鎖就等 Phaser 的 `unlocked` 事件。E2E 經 `window.__ember.audio()` 看各音效播過幾次與音樂是否在播，不斷言實際聲音。

## 美術

- 地塊、玩家、NPC、怪物、地上道具與介面圖示都是 CC0 的像素圖（Dungeon Crawl Stone Soup 圖塊），放在 `public/art/`，來源與授權在 `docs/assets.md`，由 `tools/build-art.py` 產生（指令寫在檔案開頭）。
- 資料表在 `src/data/art.ts`（路徑即 Phaser 紋理鍵、尺寸、哪個地形／怪物／NPC／道具／技能配哪張圖）；新增怪物、道具或技能時要補圖並更新 `docs/assets.md`，`src/core/art.test.ts` 會擋漏掉的。載入在 `src/render/art.ts`，要在場景 `preload` 載完整批才進 `create`，所以 `window.__ember` 等場景建好（`launch` 的 `onReady`）才出現。
- 地面整張烤進一個畫布紋理（`MapLayer`），建築是 64×64 的方塊（底面菱形中心在 (32, 48)，高度 `BUILDING_HEIGHT` 由資料表尺寸推出）；角色與怪物是 32×32 的圖，腳底在容器原點。
- 角色、怪物的待機、移動、攻擊姿勢由 `src/render/actor-sprite.ts` 用位移做出來（只位移不縮放，像素才不會糊）；`window.__ember.art()` 回報美術是否都載入與各角色目前的姿勢，Playwright 的 `e2e/art.spec.ts` 逐場景截圖到 `test-results/art-*.png`。
- 道具與技能圖示也出現在 DOM 視窗（`item-parts.ts` 的 `itemName`、`skillName`）與底部快捷欄；稀有度顏色仍只在名稱與外框。

## 文件位置

- 素材清單（音訊與美術的來源、授權、產生方式）：`docs/assets.md`
- 用語表：`GLOSSARY.md`（命名先查這裡，避開 _Avoid_ 的詞）
- ADR：`docs/adr/`
- Issue tracker：本地 Markdown，規則見 `docs/agents/issue-tracker.md`
