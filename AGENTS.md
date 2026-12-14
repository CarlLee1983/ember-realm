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

- `src/core/`：遊戲規則，純 TypeScript，**不得 import `phaser`**。單一入口 `createGame({ map, random, monsterKinds })`：下指令（`dispatch`）、以固定步長推進時間（`advance`）、讀唯讀快照（`snapshot`）、取走事件流（`drainEvents`）。亂數只能由 `random` 注入（核心不用 `Math.random`）。核心狀態只由核心自己寫，外部拿到的快照是凍結的。
- `src/render/`：Phaser 場景，只負責輸入、畫面與音效；透過核心入口操作遊戲，不直接改數值。例外：畫面可以 import 核心匯出的「不改狀態的純函式」（如 `deriveStats`、`checkCreation`）做預覽與按鈕狀態；狀態變更只能經 `createGame` 的 `dispatch`。
- `src/data/`：資料定義（地圖、之後的道具、怪物、掉寶表等），與規則程式分離。
- 尋路使用 `easystarjs`（同步模式），不自己寫尋路。

## 測試

- 單元測試只走核心入口（`createGame`），對字面期望值斷言，用小型測試地圖；不測內部函式。唯一例外是 `src/core/town.test.ts`：刻意用正式的地圖與怪物資料，驗證資料本身（生成點引用的種類存在、城外開局打兩隻怪就升級）。
- E2E 只測瀏覽器行為（載入、點擊、狀態改變）。開發／測試模式下 `window.__ember` 提供快照與格子座標換算，正式建置不存在。

## 畫面

內部解析度 960×540，整數倍放大（`pixelArt`）；地塊 64×32 菱形；物件依 `x + y` 排深度；底部面板高 96 px。

## 文件位置

- 用語表：`GLOSSARY.md`（命名先查這裡，避開 _Avoid_ 的詞）
- ADR：`docs/adr/`
- Issue tracker：本地 Markdown，規則見 `docs/agents/issue-tracker.md`
