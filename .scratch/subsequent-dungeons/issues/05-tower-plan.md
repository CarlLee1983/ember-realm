# 05: Wave 4 — 回燈塔改造方案

Type: grilling
Status: resolved
Blocked by: 01

## Question

「回燈塔」（`tower`，65–70 級，危險區，綁定引燈港）是整個遊戲目前的終點高塔，也是唯一掉落全七種武器史詩的終局地標，具有獨特的「深淵海霧 `O`＋雙環走道＋中央高台首領＋南側**望海臺**（`towerLookout`）遠船點燈回應演出」結構。現況只有單層 `36×40`、**4 種一般怪**（淺 2：`beacon-hound` 巡燈犬、`mirror-moth` 鏡翅蛾；深 2：`backlit-guard` 逆光侍衛、`flameless-keeper` 無焰司鏡）、首領 `last-watchman`（最後的守夜人，招式「熄光」半徑 3），以及 65 級任務收集 8 個 `old-lens`。

**已定案（2026-12-25）：樓層數至少 7 層**，以 **7 層逐層收窄高塔** 為基準方案。尚待確認：

1. Wave 4 維持既有 4 種怪靠地形與組合變化區隔，還是放寬「不新增怪物」前提、為中層補入 2–4 種高塔專屬怪？
2. 1F–6F 的 6 個上樓口是否全數納入 `foundStairs`（並新增 `stairsDirection: 'up'` 文案）？
3. 在 `world/continent` 雙口（接 `dock` 與 `sluice`）的情況下，兩者是否都落在 1F？

## Options

### 選項 A（推薦基準）：7 層逐層收窄高塔（`64 → 60 → 56 → 52 → 48 → 44 → 40`）

| 樓層 | 地圖 id | 尺寸 | 空間與戰鬥節奏（基準：複用既有 4 種怪） |
| --- | --- | --- | --- |
| 1F 塔基迴廊 | `tower` | 64×64 | 海霧深淵＋寬雙環；純淺處，**巡燈犬**高速追擊為主（預留接 `sluice` 與未來 `dock` 棧橋雙口） |
| 2F 折射鏡廊 | `tower-2f` | 60×60 | 多孔光井＋隔井窄橋；純淺處，**鏡翅蛾**隔著光井遠射折光施法為主＋少量巡燈犬 |
| 3F 雙環風廊 | `tower-3f` | 56×56 | 斷橋與內外環切換；純淺處，巡燈犬＋鏡翅蛾混合巡守 |
| 4F 逆光石階 | `tower-4f` | 52×52 | 淺深交界層；前段犬＋蛾，後段轉深處**逆光侍衛**（嚴守深處離入口遠於淺處） |
| 5F 侍衛窄橋 | `tower-5f` | 48×48 | 純深處；窄橋與轉角柱廊，**逆光侍衛**近身重擊埋伏為主 |
| 6F 無焰鏡廳 | `tower-6f` | 44×44 | 純深處；交錯光井與交叉火網，逆光侍衛扛前排＋**無焰司鏡** 1 秒前搖光束 |
| 7F 回燈頂台 | `tower-top` | 40×40 | 塔頂露台；中央高台坐鎮**最後的守夜人**，南側完整保留**望海臺**（`towerLookout`）與遠船點燈回應演出；**外環可不驚動首領繞過塔心直達望海臺** |

- **優點**：
  - 層數達標（7 層，對標天堂高塔規模），塔身逐層收窄越往上越緊湊，有明顯終章高塔壓迫感與氣勢。
  - 完整保留 `towerLookout`、`paintOutlook` 與 `paintTowerSigns` 遠船點燈演出（改綁 `tower-top`）。
  - 雙入口相容 `world/continent`：1F 預留與 `sluice` 相接之餘，保留西側外棧橋位置以便未來銜接折桅船塢。

### 選項 B：7 層以上（8–10 層，高層塔格局）

- 比照傲慢之塔／象牙塔高層格局繼續往上疊至 8–10 層。
- **前提與代價**：單層須更緊湊（或額外放寬跑屍／掉落物保留機制），且建議搭配 Wave 4 補新怪，否則僅靠 4 種既有怪重複感會顯著偏高。

## 關鍵設計約束（7 層高塔）

1. **跑屍時間約束**：
   - 單層最短路壓在約 **60–90 步（15–22 秒）**，讓 1F→7F 爬樓約 **1.8–2.5 分鐘**。
   - 從引燈港心走回 7F 頂台不超過 **3.5 分鐘**，確保 5 分鐘地上掉裝保留期內撿得回來。
2. **怪物豐富度取捨（待 Wave 4 拍板）**：
   - 方案一：維持「不新增怪物」前提，靠每層光井、斷橋、窄橋與既有 4 怪的組合變化拉開節奏。
   - 方案二：放寬「不新增怪物」前提，為中層補入 2–4 種高塔專屬怪（須同步更新 `wildlife-content.test.ts`、`hunts.test.ts`、`coast-content.test.ts` 與美術素材）。
3. **上樓口探索機制**：
   - 1F–6F 共 **6 個上樓口**皆納入 `foundStairs`；依 [01-shared-architecture-and-save-migration.md](01-shared-architecture-and-save-migration.md) 在 `Portal` 支援 `stairsDirection: 'up'`，顯示「已找到通往〈樓層名〉的上樓口」。

## 視覺與技術注意事項

- `tower` 的首領重生計時 id `tower-boss` 保持不變。
- 望海臺（`towerLookout`）演出需從 `tower-map.ts` 解耦為可跨層匯出（或搬至 `tower-top-map.ts` 並更新 `src/render/tower.ts` 的 `beaconLamps`、`towerSigns`）。
- 同時改寫 `src/core/coast-travel.test.ts` 的硬編碼雙環路線斷言，改以距離首領 > 10 格且能到達望海臺作為行為契約。

## Answer

2026-12-26 與使用者確認定案（「全依建議」）：

- **樓層格局**：採 **7 層逐層收窄高塔**（`64 → 60 → 56 → 52 → 48 → 44 → 40`：`1F 回燈塔 tower`、`2F 折射鏡廊 tower-2f`、`3F 雙環風廊 tower-3f`、`4F 逆光石階 tower-4f`、`5F 侍衛窄橋 tower-5f`、`6F 無焰鏡廳 tower-6f`、`7F 回燈頂台 tower-top`）。
- **怪物陣容（Q1）**：維持既有 4 種一般怪（`beacon-hound`、`mirror-moth`、`backlit-guard`、`flameless-keeper`）與首領 `last-watchman`（`tower-boss` 重生計時 id 不變），零新怪、零新圖，靠 7 層空間與編組變化拉開節奏。
- **空間管線與調色（Q2）**：採**混合式**——**1F 與 7F 留在 `coastMaps` 露天瞰海**（含 `aboveSea` 海霧深淵），**2F–6F 進 `underground` + `silhouetteFloors`**（塔內石磚剪影＋中空光井）。全案不新增 `public/` 原圖，經 `floorTheme` 複用 `tower` 底圖並逐層冷暖調色區分高度感。
- **上樓口探索與樓梯解耦（Q3）**：1F–6F 共 **6 個上樓口**全數納入 `foundStairs`（`stairsDown: true, stairsDirection: 'up'`，`saveVersion = 8` 不變）；`stairs-found` 事件加選填 `direction?: 'up' | 'down'`，訊息顯示「已找到通往〈樓層名〉的上樓口」。畫面樓梯方向與探索脫鉤：上行畫 2×1 `stairwell-up`、下行退回前一層畫 2×3 `stairwell-down`。
- **對外雙入口（Q4）**：`sluice`（北側 2 格）與未來 `world/continent` 的 `dock`（西側預留乾淨石橋玄關，現階段封邊無 portal、零主動怪視野）**皆落於 1F（`tower`）**。
- **7F 頂台與任務道具（Q5）**：7F `tower-top` 為**純首領＋望海臺（0 隻一般怪）**，中央露天高台淨空至少 `10×10`（無 `boss-arch`，方便躲避半徑 3「熄光」），外環全程距首領 `> 10` 格直達 `towerLookout` 望海臺並保留遠船點燈回應與地面刻痕。65 級任務道具 `old-lens` 維持 4 種回燈塔一般怪皆掉（`monsters-coast.ts` 不改）。
