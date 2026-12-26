# 回燈塔改成天堂高塔規模：七層逐層收窄、混合海霧與石磚剪影、雙向上樓口探索與頂台望海臺

Status: ready-for-agent

決策來源：[map.md](../map.md)、[01-shared-architecture-and-save-migration.md](../issues/01-shared-architecture-and-save-migration.md)、[05-tower-plan.md](../issues/05-tower-plan.md) 與 [06-continent-compatibility-contract.md](../issues/06-continent-compatibility-contract.md)。

## Problem Statement

回燈塔（65–70 級，危險區，綁定引燈港）是目前整個遊戲的終局地標，也是唯一掉落全七種武器史詩的高塔，但現況僅為單層 `36×40` 地圖：

- 全層只有 4 種一般怪（淺 2：`beacon-hound` 巡燈犬、`mirror-moth` 鏡翅蛾；深 2：`backlit-guard` 逆光侍衛、`flameless-keeper` 無焰司鏡）、首領 `last-watchman`（最後的守夜人，`tower-boss`，招式「熄光」半徑 3），以及南側**望海臺**（`towerLookout`）與遠船點燈回應演出，全部擠在同一張小圖上，缺乏終局高塔層層攀升的氣勢。
- `src/render/stairwell.ts` 與 `src/render/portal-door.ts` 目前把「走近 8 格才標示的探索機制（`stairsDown`）」與「畫成下行 2×3 石階（`down`）」綁在一起，無法正確呈現往上爬的回燈塔樓口；`stairs-found` 事件與 `src/render/messages.ts` 也只有「下樓口」文案。
- `src/render/tower.ts`、`src/render/map-layer.ts`、`src/render/map-decor.ts`、`src/render/ambient.ts`、`src/render/watercourse.ts`、`src/core/coast-travel.test.ts`、`src/core/overland.test.ts` 與 `e2e/coast.spec.ts` 存在寫死單層 `tower` 座標與望海臺的耦合。
- `src/core/zones-content.test.ts` 要求首領所在地圖本身必須含一般怪生成點；`src/core/balance-bot.ts` 的 `huntMapFor` 會直接把等級段均分到 `zone.maps.length`，在「7 層但頂層純首領無一般怪」的結構下會略過中層或卡向無怪頂台。
- 尚未支援 `entrance` 明確入口欄位與獨立存檔格局遷移欄位 `towerLayoutVersion`。

## Solution

回燈塔保留既有地圖 id `tower` 作為 1F，新增 2F–6F（`tower-2f`～`tower-6f`）與 7F 頂台（`tower-top`），擴建為 **7 層逐層收窄高塔（`64 → 60 → 56 → 52 → 48 → 44 → 40`）**：

- **混合管線**：**1F 塔基與 7F 頂台**留在 `coastMaps` 露天瞰海（外圍 `O` 經 `aboveSea` 渲染海霧深淵，帶來「自塔內爬出迎面海風與遠船燈火」的開闊反差）；**2F–6F** 進入 `underground` + `silhouetteFloors`（塔內石磚牆＋剪影＋中空光井 `O`）。全案透過 `floorTheme` 複用 `tower` 底圖並逐層冷暖調色區分高度感，**不新增任何 `public/` 原圖**。
- **不變前提**：不新增怪物種類或裝備、不改 65–70 等級段、不改 `tower-boss` 重生計時 id、不改 65 級任務道具 `old-lens` 掉落（4 種回燈塔一般怪皆掉，`monsters-coast.ts` 不改）、不放寬 `balance-targets.ts` 窗口。
- **雙向上樓口探索與渲染解耦**：1F–6F 共 **6 個上樓口**全數加入 `foundStairs`（`stairsDown: true, stairsDirection: 'up'`，維持 `saveVersion = 8`）；`stairs-found` 新增選填 `direction?: 'up' | 'down'`，`messages.ts` 依方向輸出「已找到通往〈樓層名〉的上樓口」。畫面樓梯方向改由 `stairsDirection` 與探索脫鉤：上行畫 `2×1` `stairwell-up`、下行退回前一層畫 `2×3` `stairwell-down`。
- **外部相容與舊進度遷移**：`sluice`（北側 2 格）與未來 `world/continent` 的 `dock`（西側預留乾淨石橋玄關，現階段封邊無 portal、零主動怪視野）**皆落於 1F**。新增獨立選填存檔欄位 `towerLayoutVersion = 1`（共用 `layoutMoveNotice?: true`），只搬移一次舊 `tower` 的角色、地上道具與記點至 1F 入口。

## User Stories

### 規模、探索與雙向樓梯

1. 身為挑戰終局高塔的玩家，我想從 1F（`64×64`）一層層攀升到逐層收窄的 7F（`40×40`），感受越往上越緊湊、最後跨出石塔看見海霧與遠船燈火的高塔氣勢。
2. 身為探索的玩家，我想 1F–6F 的上樓口走近 8 格內看得見才標示在小地圖與世界地圖，且訊息欄正確顯示「已找到通往〈樓層名〉的上樓口」；從上層走下來時自動算找到。
3. 身為看重畫面一致性的玩家，我想往上爬的樓口畫成嵌牆 2×1 上行石階（`stairwell-up`），往回退的樓口畫成嵌牆 2×3 下行石階（`stairwell-down`），不會再上下顛倒。
4. 身為換層的玩家，我想每個樓梯口落腳點都在主動怪視野之外，且室內返程尋路不會斜步踩回前一樓層的切換點。

### 怪物、任務與頂台演出

5. 身為 65–70 級練等的玩家，我想在既有 4 種怪的配置下，每一層都能體驗不同地形節奏：寬雙環追擊、多孔光井隔井遠射、斷橋切換、淺深轉折、窄橋埋伏、交叉光井火網。
6. 身為解 65 級任務的玩家，我想在 1F–6F 邊爬邊從 4 種回燈塔一般怪收集 8 片 `old-lens`，爬上 7F 頂台時能沿外環（全程距首領 `> 10` 格、無一般怪）安全抵達望海臺看遠船點燈回應。
7. 身為挑戰首領的玩家，我想在 7F 中央露天石台（淨空至少 `10×10` 格、無室內石拱門）與最後的守夜人交戰，穩定閃避半徑 3、前搖 2 秒的「熄光」。
8. 身為不幸陣亡的玩家，我想從引燈港心走回 7F 頂台不超過 **3.5 分鐘**，確保 5 分鐘地上掉裝保留期內撿得回裝備。

### 外觀、效能與維護

9. 身為玩家，我想 2F–6F 呈現隨高度變化的塔內石磚色調（不新增 `public/` 原圖），1F 與 7F 保留海霧深淵與露天望海氛圍，且在大樓層走動依然流暢（DPR 1／2 皆 `>= 48.5 fps`）。
10. 身為把角色留在舊 `tower` 的玩家，我想改版後出現在 1F 入口，裝備、任務與 `tower-boss` 重生倒數全數保留，訊息欄提示一次。
11. 身為未來合併 `world/continent` 的維護者，我想 1F 北側接 `sluice`、西側預留乾淨棧橋玄關接未來的 `dock`，且不改動 `sluice` 地形與尺寸（僅必要時更新 `portal.arrival`）。
12. 身為查官網的玩家，我想回燈塔攻略反映 7 層收窄結構、望海臺安全外環與最後的守夜人提示（無硬編碼座標），且圖鑑圖片經 `floorTheme` 正確對應 `tower`。

## Implementation Decisions

### 樓層格局（7 層逐層收窄）

| 樓層 | 地圖 id | 尺寸 | 管線 | 怪物配置與節奏 | 路程目標（240 ms/步） |
| --- | --- | --- | --- | --- | --- |
| 1F 回燈塔 | `tower` | `64×64` | `coastMaps`＋`aboveSea`＋4 格石砌樓梯核（`#`） | 純淺處：**巡燈犬**為主（寬雙環高速追擊）；北接 `sluice` 2 格、西留無 portal 石橋玄關 | 約 60–90 步（15–22s） |
| 2F 折射鏡廊 | `tower-2f` | `60×60` | `underground`＋`silhouetteFloors` | 純淺處：**鏡翅蛾**隔多孔光井（`O`）遠射折光＋少量巡燈犬 | 約 60–90 步 |
| 3F 雙環風廊 | `tower-3f` | `56×56` | `underground`＋`silhouetteFloors` | 純淺處：斷橋與內外環切換，巡燈犬＋鏡翅蛾混合巡守 | 約 60–90 步 |
| 4F 逆光石階 | `tower-4f` | `52×52` | `underground`＋`silhouetteFloors` | 淺深交界：前段犬＋蛾、後段**逆光侍衛**（`min(deep) > max(shallow)`） | 約 60–90 步 |
| 5F 侍衛窄橋 | `tower-5f` | `48×48` | `underground`＋`silhouetteFloors` | 純深處：**逆光侍衛**窄橋與轉角柱廊近身重擊埋伏 | 約 60–85 步 |
| 6F 無焰鏡廳 | `tower-6f` | `44×44` | `underground`＋`silhouetteFloors` | 純深處：交錯光井交叉火網，逆光侍衛前排＋**無焰司鏡** 1s 光束（總數 `>= 12` 隻） | 約 55–80 步 |
| 7F 回燈頂台 | `tower-top` | `40×40` | `coastMaps`＋`aboveSea`＋北側 4 格石砌樓梯間（`#`） | **0 隻一般怪**；中央露天石台坐鎮 `last-watchman`（`tower-boss`），南側保留 `towerLookout` | 上樓口→望海臺繞外環 `chebyshev > 10` |

- **跑屍時間約束**：單層最短路約 **60–90 步（15–22 秒）**，1F→7F 爬樓約 **1.8–2.5 分鐘**，引燈港心→7F 頂台總計 **`<= 3.5 分鐘`**（留足餘裕給 5 分鐘地上掉裝保留期）。
- **明確入口與防迴圈**：7 張圖皆明確填寫 `GameMap.entrance`。室內 `Pathfinder` 使用 `avoidPortals: false`，所有上／下樓 `arrival` 往返程的最短路不可斜步踩回剛離開的樓梯切換點。
- **保留既有識別與外部鄰圖**：不改 `tower` id、`tower-boss` id、`src/data/zones.ts` 等級段（65–70）、綁定據點（`port`）與怪物清單；僅在 `tower.maps` 依序附加 `tower-2f`～`tower-6f`、`tower-top`。`sluice-map.ts` 僅允許更新往 `tower` 的 `portal.arrival`，不動地形與尺寸。
- **65 級任務道具**：`src/data/monsters-coast.ts` 不更動，`old-lens` 維持 4 種回燈塔一般怪皆掉。

### 上樓口探索與雙向樓梯渲染解耦

- **`Portal` 介面**（`src/core/map.ts`）：保留 `stairsDown?: boolean` 作為「需要走近 8 格視線內發現並記入 `foundStairs`」的探索旗標（維持 `saveVersion = 8` 與既有存檔格式不變），新增選填 `stairsDirection?: 'up' | 'down'`。
  - 1F–6F 上樓口：`stairsDown: true, stairsDirection: 'up'`（2×1 並排，嵌在 4 格寬石砌牆南側）。
  - 2F–7F 下行返程口：`stairsDirection: 'down'`（2×3 並排，嵌在 4 格寬石砌牆南側）。
- **事件與訊息**：
  - `src/core/events.ts`：`stairs-found` 事件新增選填 `direction?: 'up' | 'down'`；`src/core/places.ts` 在 `stairs.stairsDirection` 有值時帶入，缺省省略以保留所有既有測試斷言。
  - `src/render/messages.ts`：`direction === 'up'` 時輸出「`已找到通往${event.name}的上樓口`」，否則輸出既有「`已找到通往${event.name}的下樓口`」。
- **畫面樓梯方向**（`src/render/stairwell.ts`、`src/render/portal-door.ts`）：
  - `stairwells` 決定 `kind` 優先讀 `portals[0]!.stairsDirection ?? (portals[0]!.stairsDown ? 'down' : 'up')`，因此上行 2×1 用 `stairwell-up`、下行 2×3 用 `stairwell-down`。
  - `leadsDown` 改判 `portal.stairsDirection ? portal.stairsDirection === 'down' : (!!portal.stairsDown || ...)`。
  - `stairwell.ts` `floors` 納入 `tower` 區全部 7 層。
  - `dungeon-terrain.ts` 比照 Wave 3 `sluice` 水閘屋做法，僅在 1F `tower` 與 7F `tower-top` 的 `'building'` 樓梯核啟用牆面繪製（`gatehouse` 模式），不把 1F／7F 整張拉進 `underground`。

### 望海臺演出遷移（`tower` → `tower-top`）

- `towerLookout` 改由 `tower-top-map.ts` 定義並匯出（或經共用匯出維持語意明確），同步更新 `src/render/tower.ts`（`beaconLamps`、`replyLights`、`paintOutlook`、`towerSigns`、`paintTowerSigns`）、`src/render/map-layer.ts`、`src/render/map-decor.ts`（`seaMarks`、`landmark`）與 `src/render/ambient.ts`（`signal` 與 `replyLights` 改判 `'tower-top'`）。
- 7F 中央高台維持露天石台（淨空至少 `10×10` 格、**不加 `boss-arch`**），完整保留 `blade`/`sail` 地面刻痕與外環安全繞行（全程距 `last-watchman` `chebyshev > 10`）。

### 混合視覺與逐層調色（零新增 `public/` 原圖）

- `src/render/floors.ts`：`underground` 與 `silhouetteFloors` 加入 `tower-2f`～`tower-6f`（**不加 `tower`、`tower-top`**）；`floorTheme` 將 `tower-2f`～`tower-6f`、`tower-top` 皆對應回 `'tower'`。
- `src/render/watercourse.ts`：`coastMaps` 加入 `'tower-top'`，保留 `'tower'`；`aboveSea` 分別對 1F `tower` 與 7F `tower-top` 定義外海深淵範圍（保留塔內封閉光井的下陷岩層）。
- `src/render/dungeon-terrain.ts`、`src/render/graded-texture.ts`、`src/render/ambient.ts`：補齊 `tower-2f`～`tower-6f` 高度遞進色票與 `Grade`（最終參數由工單 02 的 `palette-compare.png` 經使用者拍板後套用）。
- `src/render/ground-pieces.ts`：門檻已是 `64`，1F `tower`（`64×64`）自動切塊，其餘 6 層（`60×60`～`40×40`）維持單畫布。

### 舊進度搬移（維持 `saveVersion = 8`）

- 新增獨立選填頂層欄位 `towerLayoutVersion?: 1`（`src/core/save.ts` 驗證、`src/core/snapshot.ts` 輸出）。
- 讀入缺 `towerLayoutVersion` 的存檔時，呼叫共用 `relocateLayout(save, gear.world, relaidTower)`（`relaidTower = new Set(['tower'])`），將舊 `tower` 的角色、地上道具與記點搬至 1F `tower.entrance`，保留剩餘時間與 `tower-boss` 倒數，完成後寫入 `towerLayoutVersion = 1`。
- 角色有移動才設 `layoutMoveNotice = true`。與既有四個格局版本欄位及 `experienceCurveVersion` 完全獨立判斷。

### 既有測試與平衡機器人接縫

- **`src/core/zones-content.test.ts`**：現行首領規則要求 `spawn.map` 本身 `regular.length > 0`。調整為：若首領所在的 `spawn.map` 上有該區一般怪，照舊要求 `distance(boss) > distance(regular)`；若為多層練功區的純首領頂層（該圖無一般怪），改斷言該區其他樓層有一般怪（且 `zone.maps.length > 1`），單層區仍維持原限制。
- **`src/core/balance-bot.ts` `huntMapFor`**：對多層且無矩形切分的練功區，先過濾掉 `world.maps[m.mapId].monsterSpawns.length === 0` 的純首領樓層（對前 11 區零影響，對 `tower` 剛好取得 `1F..6F` 6 張練功圖），讓 Lv 65–70 均勻對應 6 層、不略過 4F、不誤闖無怪 7F。
- **平衡校準**：驗收門檻為六職業在 `tower`（65–70 級）的「練過等級段」與「湊齊目標裝備」3 種子與 10 種子平均各落在 1–1.5 小時，並通過執燈者下界、變身卷軸上界組與 `balance-boss-all.slow.test.ts -t 回燈塔`（若 4 種子波動，先跑 24 種子 `rollLoot` 直測驗證再決定是否調整）。禁止放寬 `src/data/balance-targets.ts` 窗口或 `seedCapFactor`。

## Testing Decisions

1. **核心與結構測試**
   - `stairs.test.ts`、`messages.test.ts`、`stairwell.test.ts`、`portal-door.test.ts`：TDD 覆蓋 `stairsDirection: 'up' | 'down'`、事件省略／帶入、上／下樓口文案與雙向嵌牆繪製。
   - 新增 `tower.test.ts`（1F–3F）、`tower-upper.test.ts`（4F–6F）、`tower-top.test.ts`（7F 純首領、露天淨空 ≥ 10×10、安全外環 `chebyshev > 10` 繞過首領達望海臺、`port → 7F` 跑屍 `<= 3.5 min`、全 7 層無孤島、落腳零驚動、防迴圈）。
   - 更新 `zones-content.test.ts`、`wildlife-content.test.ts`、`expedition.test.ts`、`overland.test.ts`、`coast-travel.test.ts`、`town.test.ts`（總圖數 24→30）。
2. **存檔與名冊**
   - `save.test.ts`、`resume-effects.test.ts`、`save-dungeon-layout.test.ts`、`persistence/dungeon-layout.test.ts`、`e2e/old-progress.spec.ts`：驗證 `towerLayoutVersion` 搬移、不重搬、與既有版本欄位獨立、名冊各自提示。
3. **畫面層與官網**
   - 更新 `watercourse.test.ts`、`dungeon-terrain.test.ts`、`brick-scan.test.ts`、`map-decor.test.ts`、`landscape.test.ts`、`official/catalog.test.ts`。
4. **瀏覽器與效能量測**
   - E2E：`e2e/coast.spec.ts`、`e2e/stairs.spec.ts`、`e2e/official-*`。
   - `tools/measure/walk-fps.spec.ts`：擴充 `tower` 代表樓層（含 1F `64×64`、中層石磚光井與 7F `tower-top`）的 DPR 1／2 幀率量測（門檻 `>= 48.5 fps`）。
   - `python3 -B -m unittest discover -s tools`。
5. **平衡回歸**
   - 3 種子：`pnpm run test:balance -t 回燈塔`；10 種子：`pnpm run test:balance-full -t 回燈塔`；首領：`balance-boss-all.slow.test.ts -t 回燈塔`（禁止將 `BALANCE_REPORT=1` 與 `-t` 合用）。

## Out of Scope

- 新增怪物種類、裝備、首領新招式、化身獵物或改動 65–70 等級段。
- 新增 `public/` 美術原圖。
- 改動 `sluice` 地形與尺寸或戶外地圖（`world/continent` 的 `dock` 棧橋僅在 1F 預留無 portal 玄關）。
- 7F 室內 `boss-arch` 拱門或洞窟烘焙。
- 地圖迷霧、樓層傳送捷徑或迷宮內商人。

## Further Notes

- 關聯工單：`issues/01-tower-tests-stairs-up-and-migration-seam.md` 到 `issues/09-tower-final-acceptance.md`。
- 用語遵循 `GLOSSARY.md`。
