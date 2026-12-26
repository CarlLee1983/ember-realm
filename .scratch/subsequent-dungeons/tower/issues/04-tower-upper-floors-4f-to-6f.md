# 04: 回燈塔 4F–6F 格局（`tower-4f`、`tower-5f`、`tower-6f`）

**What to build:** 實作回燈塔上段三層：`4F tower-4f`（`52×52` 淺深交界）、`5F tower-5f`（`48×48` 純深處侍衛窄橋）、`6F tower-6f`（`44×44` 純深處交叉光井與無焰司鏡火網），註冊進 `world.ts` 與 `zones.ts`，建立 `tower-upper.test.ts` 驗證三層不變量。

**Blocked by:** 03

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 新增 `src/data/tower-4f-map.ts`（4F `52×52`）：明確 `entrance`；前段淺處（`beacon-hound`＋`mirror-moth`）、後段深處（`backlit-guard`），嚴守 `min(deep) > max(shallow)`（自 4F 入口計算距離）；2×3 `stairsDirection: 'down'` 返 3F、2×1 `stairsDown: true, stairsDirection: 'up'` 往 5F
- [x] 新增 `src/data/tower-5f-map.ts`（5F `48×48`）：明確 `entrance`；窄橋與轉角柱廊，純深處 `backlit-guard` 近身埋伏為主；2×3 下返 4F、2×1 上往 6F
- [x] 新增 `src/data/tower-6f-map.ts`（6F `44×44`）：明確 `entrance`；交錯光井交叉火網，純深處 `backlit-guard` 前排＋`flameless-keeper`（1 秒前搖光束），總數 `>= 12` 隻；2×3 下返 5F、2×1 上往 `tower-top`
- [x] 將 `tower-4f`～`tower-6f` 註冊至 `src/data/world.ts` 與 `src/data/zones.ts`（`tower.maps`）
- [x] 驗證三層各自單層最短路約 55–90 步、無孤島、落腳零驚動、生成點切比雪夫距離 `>= 3`、返程尋路不斜步踩回切換點
- [x] 新增 `src/core/tower-upper.test.ts` 驗證 4F 淺深分界、5F–6F 純深處與數量、防迴圈及連通性

## Comments

- **2026-12-26**：已完成 4F `tower-4f`（52×52, 24 隻, 4dir 73 步）、5F `tower-5f`（48×48, 22 隻, 4dir 59 步）、6F `tower-6f`（44×44, 22 隻, 4dir 61 步），`tower-upper.test.ts` 7/7 全數通過。
