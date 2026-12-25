# 01: 跨座共用架構與存檔遷移

Type: grilling
Status: resolved
Blocked by: 無

## Question

後續四座地下城（熄火礦坑、熄燈聖殿、逆潮水道、回燈塔）要**依序分座上線**，且未來會與 `world/continent` 合併。需要定案四個跨座共用的架構決定：

1. **存檔格局版本如何泛化？**
   現況 `src/core/save.ts` 只有單一 `dungeonLayoutVersion = 2`，寫死搬遷 `dungeon`、`crypt`、`vault` 三張舊圖（且透過寫死的 `dungeonEntrances = { dungeon: 'field', crypt: 'foundry', vault: 'crypt' }` 查上游地圖的第一個切換點）。後續四座分批上線時，如果共用同一個版本號，改第二座會讓第一座的角色又被搬一次。
2. **明確入口怎麼接軌 `world/explicit-entrances`？**
   `b25b4fe`（在 `world/explicit-entrances` 分支）已經給 `GameMap` 加了 `entrance` 欄位並讓 `checkWorld` 驗證它。本分支切自 `main`，尚未併入 `b25b4fe`。
3. **「找到下樓口」怎麼支援回燈塔？**
   現況 `src/core/stairs.ts` 用 `stairsDown?: boolean` 與 `foundStairs` 標記往深處的樓口；礦坑、聖殿、水道都是往下走，直接複用即可，但回燈塔是**往上爬**。
4. **哪些測試與文字硬編碼需要跟著改從地圖資料查位置？**

## Proposed Decisions（推薦方案）

### 1. 存檔格局版本：按座獨立的選填欄位（維持 `saveVersion = 8`）

在 `src/core/save.ts` 保留既有的 `dungeonLayoutVersion`（地城四層）不動，並新增**選填物件欄位**或**四個獨立選填整數欄位**：

- **推薦：獨立選填欄位**（與 `dungeonLayoutVersion` 及 `world/continent` 的 `continentLayoutVersion` 風格一致，合併衝突最小）：
  - `mineLayoutVersion?: 1`（涵蓋 `mine`、`shaft`、`core`）
  - `templeLayoutVersion?: 1`（涵蓋 `temple`，未來擴層新增的地圖不需搬移）
  - `sluiceLayoutVersion?: 1`（涵蓋 `sluice`）
  - `towerLayoutVersion?: 1`（涵蓋 `tower`）
- 另可保留既有的 `layoutMoveNotice?: true`，只要任一座的遷移實際移動了角色位置就設為 `true`（多角色名冊各自保存，後選的角色仍看得到自己的提示）。
- 訊息文案評估：沿用「格局已改變，你回到了本層入口」（或按座顯示名稱，例如「熄火礦坑格局已改變，你回到了本層入口」）。
- **對照選項**：單一選填物件 `layoutVersions?: { mine?: number; temple?: number; sluice?: number; tower?: number }`。優點是擴充新地圖不再加頂層欄位，缺點是和 `dungeonLayoutVersion`、`continentLayoutVersion` 命名風格不同。

### 2. 明確入口：採與 `world/explicit-entrances` 相同的欄位語意

- 建議在 Wave 1 實作前（或工單 01 內），只先引進「明確入口」的最小契約（讓 `GameMap` 可填 `entrance` 座標，並讓舊存檔搬遷與距離檢查優先讀它；尚未填寫的舊地圖仍維持既有回退，避免一次碰 17 張戶外圖製造與 `world/continent` 的合併衝突）。
- 具體與 `world/continent` 的對齊見 [06-continent-compatibility-contract.md](06-continent-compatibility-contract.md)。

### 3. 樓口探索機制

- **礦坑、聖殿、水道**：直接沿用 `stairsDown: true`、`foundStairs` 與 `stairsSightRange = 8`。
- **回燈塔（Wave 4）**：向上爬的階梯若要享有同樣「走近看到才標示」的探索感，建議保留 `foundStairs` 欄位不變（不升存檔版本），只在 `Portal` 上新增選填顯示方向（例如 `stairsDirection?: 'up' | 'down'`），`stairs-found` 事件與訊息依方向輸出「已找到通往〈樓層名〉的下樓口／上樓口」。

### 4. 需改從地圖資料查位置或同步更新的既有檔案盤點

| 檔案 | 影響範圍 | 對應處理 |
| --- | --- | --- |
| `src/core/expedition.test.ts` | 驗 `mine`/`shaft`/`core`、`temple` 等的入口、深度排序與 portal 清單 | 改用明確入口或 `test-places.ts`；新增樓層納入無孤島檢查 |
| `src/core/wildlife-content.test.ts` | 寫死各區物種數量與分層規則 | 維持總物種數不變，確認跨樓層不遺漏／不重複 |
| `src/core/hunts.test.ts` | 驗獵物位置、距離與淺深分類 | 隨獵物搬家同步核對 `hunts.ts` 的 `shallow` 集合 |
| `src/core/coast-travel.test.ts` | 寫死 `sluice` 與 `tower` 的路線座標點與 `towerLookout` | Wave 3/4 改由地圖資料查出路線與望海臺 |
| `src/core/town.test.ts` | 驗證場景切換點連通與 `foundStairs` | 隨新樓層與切換點擴充 |
| `src/render/map-decor.test.ts` | 寫死裝飾、`channelInlays` 等座標 | 隨新格局重放或改資料驅動 |
| `src/render/dungeon-terrain.test.ts` | 寫死地城／礦坑牆面與裝置座標 | 隨新格局更新 |
| `src/official/region-advice.ts` | 手寫攻略含礦坑硬編碼座標 `（25, 3）` | Wave 1 移除座標，只寫樓層與死路方位（其餘三座同步檢查） |

## Decisions Needed

請使用者確認：
1. 存檔遷移採用「四個獨立選填頂層欄位（`mineLayoutVersion` 等）」還是「`layoutVersions` 物件」？
2. 移動提示是否沿用統一字句或改為包含地下城名稱？
3. 回燈塔的向上樓口是否要納入 `foundStairs` 探索機制？

## Answer

2026-12-25 與使用者確認定案：

- 存檔格局版本採**四個獨立選填頂層欄位**（`mineLayoutVersion` / `templeLayoutVersion` / `sluiceLayoutVersion` / `towerLayoutVersion`），維持 `saveVersion = 8`，與既有的 `dungeonLayoutVersion` 及連續大陸的 `continentLayoutVersion` 互不衝突。
- 移動提示沿用 `layoutMoveNotice?: true`（多角色名冊各自保存，後選的角色仍看得到提示）。
- `GameMap` 採用與 `world/explicit-entrances` 一致的選填 `entrance?: Tile` 欄位；搬移優先讀 `entrance`，缺省才回退舊表。
- 回燈塔 1F–6F 上樓口規劃納入 `foundStairs`，支援 `stairsDirection: 'up'` 顯示「上樓口」文案（留待 Wave 4 實作）。
