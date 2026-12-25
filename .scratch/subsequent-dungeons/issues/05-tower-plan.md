# 05: Wave 4 — 回燈塔改造方案

Type: grilling
Status: ready-for-human
Blocked by: 01

## Question

「回燈塔」（`tower`，65–70 級，危險區，綁定引燈港）是整個遊戲目前的終點高塔，具有獨特的「深淵海霧 `O`＋雙環走道＋中央高台首領＋南側**望海臺**（`towerLookout`）遠船點燈回應演出」結構。現況只有單層 `36×40`、**4 種一般怪**（淺 2：`beacon-hound` 巡燈犬、`mirror-moth` 鏡翅蛾；深 2：`backlit-guard` 逆光侍衛、`flameless-keeper` 無焰司鏡）、首領 `last-watchman`（最後的守夜人，招式「熄光」半徑 3），以及 65 級任務收集 8 個 `old-lens`。需要確認：

1. 改造成 **2 層高塔**（推薦）還是 **3 層高塔**？
2. 塔內是**往上爬**，上樓口要不要複用「走近才標示」探索機制？
3. 如何完整保留「望海臺」遠船點燈演出與「不驚動首領繞過塔心直達望海臺」的體驗？

## Options

### 選項 A（推薦）：2 層高塔（72×72 / 64×64）

| 樓層 | 尺寸與定位 | 外觀主題 | 怪物配置 |
| --- | --- | --- | --- |
| 1F 回燈塔・塔基（`tower`） | 72×72，海霧深淵＋內外雙環＋放射光井迴廊 | 維持高塔深淵 `O`＋海霧色調＋石柱燈座 | 淺處 2 種（巡燈犬、鏡翅蛾）為主，內外環各有環路（截斷任一環仍可上樓）；接 `sluice` 入口安全無主動怪 |
| 2F 回燈頂台（`tower-crown`，新圖） | 64×64，環形觀景台＋中央燈心高台＋南側望海臺 | 高空冷藍海霧＋黃銅鏡座＋石欄＋**完整保留 `paintOutlook` 與 `paintTowerSigns` 遠船點燈演出** | 深處 2 種（逆光侍衛、無焰司鏡）守在鏡廊；中央高台坐鎮「最後的守夜人」；**外環可不驚動首領直達南側望海臺** |

- **優點**：
  - 「往上爬兩層到達燈頂望海臺」最有終章高塔感，且每層都有足夠的怪物種類支撐。
  - 完整保留 `towerLookout` 與遠船點燈演出，僅需把 `towerLookout` 與 `src/render/tower.ts` 的 `beaconLamps`、`towerSigns` 改綁頂層座標（若採單檔匯出則搬至 `tower-crown`）。
  - 雙入口相容 `world/continent`：1F 預留與 `sluice` 相接之餘，保留西側外棧橋位置以便未來銜接折桅船塢。

### 選項 B：3 層高塔（1F 塔基 → 2F 折光鏡層 → 3F 回燈頂台）

- 1F 塔基（`beacon-hound`＋`mirror-moth`）→ 2F 折光鏡層（四種混編＋解謎感雙環鏡陣）→ 3F 回燈頂台（`backlit-guard`＋`flameless-keeper`＋首領＋望海臺）。
- **優點**：層數更像完整的終局地標。
- **缺點**：4 種怪拆三層略顯重複，且 65–70 級練功往返時間較長。

## 視覺與技術注意事項

- `tower` 的首領重生計時 id `tower-boss` 保持不變。
- 望海臺（`towerLookout`）演出需從 `tower-map.ts` 解耦為可跨層匯出（或搬至 `tower-crown-map.ts` 並更新 `src/render/tower.ts`）。
- 樓口方向依 [01-shared-architecture-and-save-migration.md](01-shared-architecture-and-save-migration.md) 的決定，建議在 `Portal` 支援 `stairsDirection: 'up'`，沿用 `foundStairs` 並顯示「已找到通往〈樓層名〉的上樓口」。
- 同時改寫 `src/core/coast-travel.test.ts` 的硬編碼雙環路線斷言，改以距離首領 > 10 格且能到達望海臺作為行為契約。

## Decisions Needed

請使用者確認：
1. 回燈塔採用 **選項 A（2 層 72×72 / 64×64）**還是 **選項 B（3 層）**？
2. 塔內向上階梯是否納入 `foundStairs`（並新增 `stairsDirection: 'up'` 文案）？
3. 在 `world/continent` 雙口（接 `dock` 與 `sluice`）的情況下，兩者是否都落在 1F？
