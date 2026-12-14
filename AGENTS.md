# AGENTS.md

Ember Realm 的遊戲專屬規則。跨遊戲共用的規則在上層 GameRepo 的 `AGENTS.md`。

## 指令

| 指令 | 用途 |
| --- | --- |
| `npm run dev` | 開發伺服器（綁 127.0.0.1） |
| `npm run build` | `tsc --noEmit` 型別檢查後 `vite build` |
| `npm test` | Vitest，只跑 `src/**/*.test.ts` |
| `npm run test:e2e` | Playwright，測試在 `e2e/`，自動啟動 dev server（port 46201） |

## 分層（ADR 0002）

- `src/core/`：遊戲規則，純 TypeScript，**不得 import `phaser`**。單一入口 `createGame({ map, random, monsterKinds, items, skills, starterKit?, save? })`：下指令（`dispatch`）、以固定步長推進時間（`advance`）、讀唯讀快照（`snapshot`）、取走事件流（`drainEvents`）、取出可存狀態（`save(savedAt)`，時鐘由呼叫端給）。亂數只能由 `random` 注入（核心不用 `Math.random`）。核心狀態只由核心自己寫，外部拿到的快照是凍結的。
- `src/render/`：Phaser 場景，只負責輸入、畫面與音效；透過核心入口操作遊戲，不直接改數值。例外：畫面可以 import 核心匯出的「不改狀態的純函式」（如 `deriveStats`、`checkCreation`）做預覽與按鈕狀態；狀態變更只能經 `createGame` 的 `dispatch`。
- `src/persistence/`：localStorage 存取（注入 `StorageLike`，Vitest 用記憶體版）與自動存檔（收到核心的 `save-due` 事件、每 30 秒寫入）。不 import `phaser`。
- `src/data/`：資料定義（地圖、之後的道具、怪物、掉寶表等），與規則程式分離。
- 尋路使用 `easystarjs`（同步模式），不自己寫尋路。

## 測試

- 單元測試只走核心入口（`createGame`），對字面期望值斷言，用小型測試地圖；不測內部函式。唯一例外是 `src/core/town.test.ts`：刻意用正式的地圖與怪物資料，驗證資料本身（生成點引用的種類存在、城外開局打兩隻怪就升級）。
- E2E 只測瀏覽器行為（載入、點擊、狀態改變）。開發／測試模式下 `window.__ember` 提供快照與格子座標換算，正式建置不存在。

## 存檔

- 存檔結構與驗證（zod）在 `src/core/save.ts`，帶 `version`；讀入一律經 `parseSave`／`parseSaveText`，被拒時回報原因，不丟例外，也不動 localStorage 現有的存檔。怪物與地上的掉落物不存（載入時依地圖重新生成怪物；掉落物只停留一分鐘），金幣、背包、身上裝備存在 `inventory`，倉庫內容存在 `storage`；存檔裡資料表沒有的道具 id 載入時丟掉。
- **之後的 ticket 新增任何需要保留的狀態（背包、金幣、倍率、快捷欄、死亡與回城相關設定等）時，必須擴充存檔結構（必要時遞增版本）並補「存出再讀入」的往返測試**；不存的狀態要在 ticket 裡寫明理由。
- 啟動時讀不出來的存檔，原文先複製到 `ember-realm:save.corrupt` 再開新遊戲，建角畫面顯示說明；建角畫面也有「匯入存檔」（與選項視窗共用 `import-field.ts`），給換電腦的玩家。
- 背包視窗按 `I`、角色資訊按 `C`、技能視窗按 `K`。選項視窗按 `O` 開關：顯示最後存檔時間，匯出／匯入 JSON；匯入成功後重新載入頁面。

## 城鎮與 NPC

- 安全區（`safeZone`，矩形清單）與 NPC（商人、倉庫管理員、守衛）都定義在地圖資料（`src/data/town-map.ts`，`parseMap` 的第四個參數）；商人的價目（購買價）寫在他的 NPC 資料裡，賣出價依道具基準價 × `shopRules.sellPriceRatio`。怪物不會進入安全區，玩家在安全區時怪物放棄追擊（完整的脫戰與回原處在 ticket 09），安全區內自然回復為 `regenRules.safeZoneMultiplier` 倍。NPC 佔著自己的格子。
- 指令 `interact`（走到旁邊後發出 `npc-interacted`，畫面依身分開商店、倉庫或對話框）、`buy`／`sell`／`deposit`／`withdraw`（要站在對應 NPC 旁邊，成交發出 `transaction` 與 `save-due`）。規則在 `src/core/shop.ts`、`storage.ts`、`town-services.ts`。倉庫不計負重；取出與購買同樣不得超過負重上限；穿在身上的裝備不能賣或存。
- 視窗（`src/render/overlay/` 的 shop／storage／dialogue）由 `mountOverlay` 回傳的 `onEvent` 打開，場景以 `tapEvents` 把事件轉給它；NPC 走遠（快照 `inReach` 變 false）就自動關閉。

## 快捷欄、技能與消耗品

- 技能（`src/data/skills.ts`：重擊類 `strike`、增益類 `buff`）從 1 級就能用，沒有學習系統；消耗品的效果寫在道具資料的 `use`（`restore` 回復 HP／MP、`return-to-town` 回城）。新角色的起始配備與快捷欄配置在 `src/data/starter-kit.ts`，由 `createGame` 的 `starterKit` 選項注入，建角時才發。
- 快捷欄 8 格（`hotbarSize`），指令的 `slot` 從 0 起算、畫面與數字鍵 1–8 從 1 起算。指令 `set-hotbar`（`entry` 為 `null` 清空）、`use-hotbar`、`use-item`（背包視窗的「使用」）、`return-to-town`（從背包找一張回城卷軸，與 `use-item` 同一條路）。被拒的原因（`on-cooldown`、`not-enough-mp`、`no-target-in-range`、`item-not-found`……）由數字鍵處理器顯示在訊息欄。
- 冷卻與生效中的增益只存在模擬裡、不存檔（重新載入視同結束）；快捷欄配置存在存檔的 `hotbar`。增益併入衍生數值（`src/core/skills.ts` 的 `buffedBonuses`），快照的 `derived` 與背包的穿戴比較都含增益。
- 回城（`returned-to-town`＋`save-due`）與死亡重生共用 `moveToTown`；ticket 09 有多張地圖後，在那裡切換目前地圖。用藥不算戰鬥（不延後自然回復），技能出手才算。

## 畫面

內部解析度 960×540，整數倍放大（`pixelArt`）；地塊 64×32 菱形；物件依 `x + y` 排深度；底部面板高 96 px。

## 文件位置

- 用語表：`GLOSSARY.md`（命名先查這裡，避開 _Avoid_ 的詞）
- ADR：`docs/adr/`
- Issue tracker：本地 Markdown，規則見 `docs/agents/issue-tracker.md`
