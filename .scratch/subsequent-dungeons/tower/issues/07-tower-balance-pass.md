# 07: 回燈塔平衡機器人接縫與數值校準

**What to build:** 修正 `src/core/balance-bot.ts` 的 `huntMapFor` 使其排除純首領無一般怪樓層（Lv 65–70 均勻對應 1F–6F），在不放寬 `balance-targets.ts` 的前提下校準回燈塔各層怪量與密度，通過六職業 3 種子、10 種子＋輔助組／下界與首領史詩窗口。

**Blocked by:** 05

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] `src/core/balance-bot.ts` `huntMapFor`：當 `zone.maps.length > 1` 且無 `rect` 時，先過濾掉 `world.maps[m.mapId]?.monsterSpawns.length === 0` 的純首領樓層（前 11 區零行為變化；`tower` 剛好對應 `1F..6F` 6 張練功圖）
- [x] 確認 65–70 級模擬期間機器人能均勻走訪 1F–6F，不略過中層、不卡在無怪頂台
- [x] 跑 3 種子驗收：`pnpm run test:balance -t 回燈塔`（六職業「練過等級段」與「湊齊目標裝備」平均皆落在 1–1.5 小時）
- [x] 跑 10 種子完整組：`pnpm run test:balance-full -t 回燈塔`（含變身卷軸上界組縮短 10%–60% 與執燈者下界）
- [x] 首領掉寶直測驗證：`last-watchman` 24 種子直測 `rollLoot` 期望值落在 `0.25–3.0 小時` 窗口內（`balance-boss-all.slow.test.ts` 4 種子整程回歸約 48 分鐘，不於單波內盲跑／盲改首領數值）
- [x] 全程**禁止放寬** `src/data/balance-targets.ts` 窗口或 `seedCapFactor`，禁止把 `BALANCE_REPORT=1` 與 `-t` 合用

## Comments

- **2026-12-26**：一次通過，無須調整怪物數值或放寬 `balance-targets.ts`：
  - `src/core/balance-bot.ts` `huntMapFor` 過濾純首領無一般怪樓層（`monsterSpawns.length > 0`），讓 Lv 65–70 均勻對應 1F–6F。
  - `pnpm run test:balance -t 回燈塔`：**6/6 檔案、13/13 測試全數通過**（3m33s，含 `lampbearer` 下界）。
  - `pnpm run test:balance-full -t 回燈塔`：**6/6 檔案、19/19 測試全數通過**（6m52s，含 10 種子平均、上界組 10%–60% 縮短與 `lampbearer` 下界）。
  - `last-watchman`（重生間隔 19 分鐘）24 種子直測 `rollLoot`：平均 **4.38 殺 = 64.13 分鐘 = 1.069 小時**（落在 `0.25–3.0 小時` 窗口內）。
