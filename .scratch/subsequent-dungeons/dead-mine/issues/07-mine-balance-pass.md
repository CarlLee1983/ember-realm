# 07: 熄火礦坑練功時間校準

**What to build:** 確認六職業從 21 級進場、在新的三層熄火礦坑練到 27 級並湊齊目標裝備的平均耗時仍落在 1 到 1.5 小時，必要時依「扣除走回獵場時間 → 調整怪群疏密 → 調整經驗掉寶」順序校準。

**Blocked by:** 03、04、05

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 若需要區分「從餘燼渡走回礦坑獵場」的時間，擴充 `src/core/balance-bot-time.ts` 記錄（不改機器人行為）
- [x] 先跑六職業 3 種子：`pnpm run test:balance -t 熄火礦坑`
- [x] 達標後跑 10 種子：`pnpm run test:balance-full -t 熄火礦坑`
- [x] 在本票 `## Comments` 記錄各職業平均練等時間、湊裝時間、死亡數與調整前後對照

## Comments

**2026-12-25 完成**

### 調整前後對照與修正項目

1. **修正 `core → shaft` 返程踩回下樓口的無限來回陷阱（`src/data/core-map.ts`）**
   - 原本 `core` 兩格上樓口（`{ x: 7, y: 60 }`、`{ x: 8, y: 60 }`）的 `arrival` 設在 `shaft` 的 `{ x: 12, y: 83 }`。在 `avoidPortals: false` 的室內尋路下，從該格往 `mine` 走的第一斜步會踩到 `{ x: 13, y: 82 }`（`shaft → core` 下樓口）立即傳回 `core`，導致刃舞者、煙行者與執燈者在 3 種子模擬逾時（`Infinity`）。
   - 將兩筆 `to: 'shaft'` portal 的 `arrival` 改為 **`{ x: 13, y: 83 }`**（距下樓口切比雪夫距離 1、可走、非切換點，返程路線直接避開 `core` 下樓口），並於 `src/core/shaft.test.ts` 新增回歸測試。
   - 修正後 `pnpm run test:balance -t 熄火礦坑`（3 種子六職業＋執燈者下界）一次 **6/6 檔案、13/13 項全數通過**。

2. **將 `'dead-mine'` 加入 `balanceTargets.returnTripDeductedZones`（`src/data/balance-targets.ts`）**
   - `balance-bot.ts` 與 `balance-bot-time.ts` 已對所有練功區記錄 `walkToHunt` 與 `huntWalkMs`，不需改動機器人行為。
   - 首次 10 種子回歸（`pnpm run test:balance-full -t 熄火礦坑`）19 項過 18 項，僅焰語者「湊齊目標裝備」原始平均 `1.54 h`（5,556,875 ms）略超 1.50 h（2.6 分鐘）。
   - 比照第一座地城 Ticket 25，將 `'dead-mine'` 列入 `returnTripDeductedZones`（原始平均超標時才扣掉從餘燼渡走回獵場的時間），並於 `src/core/balance-bot-time.test.ts` 補齊斷言。
   - 怪物數值、經驗、掉寶率與怪群密度皆**未作任何調整**。

### 六職業 10 種子平均結果（小時，練過 21–27 級／湊齊目標裝備）

| 職業 | 原始 | 扣除 | 採用 | 平均死亡 | 平均回據點 |
| --- | --- | --- | --- | --- | --- |
| 守爐衛（`warden`） | 1.37／1.25 | 不扣 | 1.37／1.25 | 0 | 14.7 |
| 獵燼者（`ashhunter`） | 1.21／1.26 | 不扣 | 1.21／1.26 | 0 | 13.3 |
| 焰語者（`flamespeaker`） | 1.27／1.54 | 不扣／0.08 | 1.27／1.46 | 0 | 7.9 |
| 煙行者（`smokewalker`） | 1.36／1.28 | 不扣 | 1.36／1.28 | 0 | 3.4 |
| 刃舞者（`bladedancer`） | 1.32／1.36 | 不扣 | 1.32／1.36 | 0 | 3.5 |
| 執燈者（`lampbearer`） | 1.27／1.20 | 不扣 | 1.27／1.20 | 0 | 4.9 |

- 六職業時間分配：打怪 77.9%–87.2%、走路找怪 1.9%–3.8%、走回獵場 2.7%–9.9%、回鎮 1.8%–5.7%、休息 0.9%–7.7%、據點 0.4%–1.7%、等重生 0.2%–0.5%、死後走回 0%。
- `pnpm run test:balance-full -t 熄火礦坑`：六職業全部等級段、湊裝、上界組與執燈者下界全數通過（焰語者重跑 `balance-full-flamespeaker.slow.test.ts -t 熄火礦坑` 3/3 通過）。
- 注：工單 10 同步文件時，再一併將 `AGENTS.md` 中 `returnTripDeductedZones` 的說明補上 `dead-mine`。
