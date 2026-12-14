# 09: 怪物生態與世界地圖

**What to build:** 城鎮外有一張野外地圖與一層地城，玩家可在場景間移動。有 5 到 6 種外觀、強度與行為不同的怪物：新手區多為被動怪，越深入主動怪越多，看到玩家就衝過來；怪物追擊超過一定距離會放棄並回原處；被擊殺的怪物過一段固定時間在原區域重生。地城的怪更強、掉寶更好。

**Blocked by:** 03（打第一隻怪：戰鬥、經驗、升級）

**Status:** resolved

- [x] 地圖以資料定義地形與可通行性，含場景切換點（`src/data/{town,field,dungeon}-map.ts`、`world.ts`；`world.test.ts`、`town.test.ts`）
- [x] 主動怪在玩家進入視野時開始追擊（Vitest）（`monster-behaviour.test.ts`）
- [x] 超過追擊距離後怪物放棄並返回生成區域（Vitest）（`monster-behaviour.test.ts`：追擊距離、安全區兩條路）
- [x] 擊殺後經固定時間在原區域重生（Vitest）（`monster-behaviour.test.ts`）
- [x] 怪物種類、數值、生成區域以資料定義（6 種，`src/data/monsters.ts` 與各地圖的生成點）
- [x] 存檔擴充：目前所在場景（`player.mapId`；`world.test.ts` 往返與回退城鎮）
- [x] Playwright：從城鎮走到野外，場景切換成功（`e2e/world.spec.ts`）

參考：`.scratch/first-playable/spec.md`、`GLOSSARY.md`、`docs/adr/`。
