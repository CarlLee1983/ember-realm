# 03: 1F 熄火礦坑主路加礦洞迷宮

**What to build:** 將 `mine` 擴建為 96×96 的南北主路＋環狀礦洞迷宮，擺入 6 種表層淺處怪群與 3 隻化身獵物（璃螳、暮狸、骷髏弓手）獨立死路，下樓口設為找到才標示。外觀先沿用現有石磚，待工單 08 烘焙。

**Blocked by:** 01

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] `src/data/mine-map.ts` 擴建為 96×96，走道寬 4、主路寬 6 鋪 2 格路面，明確填入 `entrance`
- [x] 南北兩端外部接點保留在地圖邊緣，並同步更新 `wastes` 與 `keep` 的落腳點（不動戶外地形）
- [x] 6 種淺處怪（`mine-worm`、`glare-bat`、`quartz-mole`、`canary-ghost`、`brine-newt`、`pit-weaver`）成群分布，主路全程與樓梯口落腳點不被主動怪看到，怪群互不牽連
- [x] 3 隻化身獵物（`glass-mantis`、`shade-civet`、`bone-archer`）各佔一條死路且不擋最短路；同步確認 `src/data/hunts.ts` 的座標與 `shallow` 分類
- [x] 往 2F 的下樓口設 `stairsDown: true`
- [x] 新增 `src/core/mine.test.ts` 驗證無孤島、主路安全、怪群隔離、獵物可達與下樓口探索

## Comments

- **2026-12-25**：完成原創 96×96 熄火礦坑 1F（`mine-map.ts`）：
  - 可走格 3,380，無孤島；北口 `(54, 0)`–`(55, 0)`、`spawn = entrance = { x: 54, y: 1 }`；南口 `(42, 95)`–`(43, 95)`；往 `shaft` 的 2×3 靠北牆下樓口位於西側中段 `(10..11, 50..52)`（`stairsDown: true`，落腳 `{ x: 10, y: 53 }`）。
  - 路程：北口到南口 94 步、北口到下樓口 127 步。
  - 怪物配置：70 隻（8 個大廳主動怪群 `[5,5,5,5,6,6,6,6]` 共 44 隻＋26 隻被動散怪單隻分布），0 crowding、0 shortcut、0 主路干擾、0 間距衝突；涵蓋 6 種淺處怪（`quartz-mole`: 15、`canary-ghost`: 14、`mine-worm`: 8、`glare-bat`: 7、`brine-newt`: 13、`pit-weaver`: 13）。
  - 3 條化身獵物死路（均屬 `shallow`、`cutOff: true`、回岔路 ≤ 5.76s）：`glass-mantis` `(30, 45)`、`shade-civet` `(89, 6)`、`bone-archer` `(89, 89)`。
  - `src/core/balance-bot.test.ts` 的「停住時打倒找上門的怪、撿到卷軸強化後恢復狩獵」比照 `9cb06ad`（`houndTrial()`）改用固定 `24×15` 空石室 `mineTrial()`（`seed: 1`），不讓規則測試依賴大地圖怪群位置與幸運掉落。
  - 同步更新 `wastes-map.ts`、`keep-map.ts`、`shaft-map.ts`、`hunts.ts`、`town.test.ts`、`save-dungeon-layout.test.ts`、`portal-door.test.ts`、`dungeon-terrain.test.ts`，並新增 `src/core/mine.test.ts`。
  - 驗證：`pnpm run build` 通過；`pnpm test` 234/234 檔、3121/3121 項全數通過。
