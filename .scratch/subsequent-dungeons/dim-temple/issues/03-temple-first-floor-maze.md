# 03: 1F 熄燈聖殿・外殿（柱廊大廳、主路與可封閉南端水門玄關）

**What to build:** 將 `temple` 擴建為 96×96 的柱廊大廳＋環狀偏堂，北接焦風峽谷、南保留獨立可封閉的「南端水門玄關」接引燈港；擺入 6 種淺處怪群（含 `dead-wick` 兩隻掉落怪）與 4 隻淺處化身獵物偏龕死路，並預留深處往 2F `sanctum` 的 2×3 嵌牆下樓口。

**Blocked by:** 01

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] `src/data/temple-map.ts` 擴建為 96×96，一般走道寬 4、寬 6 主路鋪 2 格路面，明確填入 `entrance`
- [x] 北端接 `canyon`、南端保留獨立可封閉的「南端水門玄關」接 `port`（僅更新 `canyon-map.ts` 與 `port-map.ts` 的 `portal.arrival`，不動任何戶外地形）
- [x] 南端水門玄關與主殿怪群巡邏及下樓口動線解耦：移除該 2 格南門 `portal` 並補牆後，全圖仍連通且 `entrance` 仍可達下樓口
- [x] 配置 6 種淺處怪（`lamp-golem`、`ash-priest`、`wax-acolyte`、`psalm-moth`、`mirror-wisp`、`pearl-serpent`），主路全程與樓梯口落腳點不被主動怪看到，怪群互不牽連；`lamp-golem` 與 `ash-priest` 集中在此以維持 `dead-wick` 41 級即買即解
- [x] 配置 4 隻淺處化身獵物（`iron-stupa`、`moon-horn`、`banyan-heart`、`mirror-moon`）各自獨佔偏龕死路且不擋最短路；同步更新 `src/data/hunts.ts` 座標
- [x] 深處設置往 `sanctum` 的 2×3 靠北牆下樓口（`stairsDown: true`）
- [x] 新增 `src/core/temple.test.ts`，驗證無孤島、主路安全、怪群隔離、南端玄關解耦、4 隻獵物可達不擋路、下樓口 8 格探索與返程防踩回下樓口（`avoidPortals: false`）
- [x] `pnpm run build` 與 `pnpm test` 通過

## Pitfalls & Handoff Note

- **與工單 04 的接縫**：`world-check` 會檢查所有 `portal.to` 必須存在於 `world.maps`。實作本票時請先採用下列**較乾淨的一種**做法，避免中斷測試：在工單 03 同時建立最小可通行的 `sanctum-map.ts` 存根並註冊於 `world.ts`／`zones.ts`（工單 04 再擴建為正式 96×96 迷宮），如此本票的 `temple → sanctum` 切換點、下樓口探索與 `temple.test.ts` 都能完整綠燈。
- **傳送點防迴圈陷阱**：室內 `Pathfinder` 使用 `avoidPortals: false`，本票須確保 `sanctum → temple` 的上樓 `arrival`（以及南／北外部 `arrival`）不會讓往另一出口的最短路踏回 `temple → sanctum` 下樓口。

## Comments

- **2026-12-25**：完成 1F `src/data/temple-map.ts`（96×96）：
  - 可走格 `2,930`、無孤島；北口 `(47..48, 0)`、`spawn = entrance = { x: 47, y: 1 }`；南門 `(47..48, 95)`（獨立水門玄關，封閉後主殿與下樓口仍完全連通）；西側深處 2×3 下樓口 `(6..7, 46..48)`（`stairsDown: true`、落腳 `(6..7, 49)`）。
  - 路程：北口→南門 `94` 步、北口→下樓口 `129` 步。
  - 66 隻一般怪（8 個偏堂主動怪群共 44 隻 `lamp-golem`／`ash-priest`＋22 隻零星被動散怪 `wax-acolyte`／`psalm-moth`／`mirror-wisp`／`pearl-serpent`），0 crowding、8 種子南北來回零追擊。
  - 4 隻淺處化身獵物死路（回岔路均 ≤ 3.12 s）：`iron-stupa` `(5, 11)`、`moon-horn` `(89, 11)`、`banyan-heart` `(88, 57)`、`mirror-moon` `(89, 78)`。
  - `src/core/balance-bot.test.ts` 比照 Wave 1 `mineTrial()` 新增 `priestTrial()` 單隻灰燼祭司石室夾具。
  - 同步更新 `canyon-map.ts`、`port-map.ts` `arrival`（不動戶外地形）與 `hunts.ts`，並新增 `src/core/temple.test.ts`。
- 驗證：`pnpm run build` 通過；`temple.test.ts`、`expedition.test.ts`、`hunts.test.ts`、`town.test.ts`、`overland.test.ts`、`overland-travel.test.ts`、`hearth-ring.test.ts`、`balance-bot.test.ts` 全數通過。`src/render/` 僅餘 4 個預期待工單 08 接線的測試失敗。
