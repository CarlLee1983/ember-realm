# 06: 與連續大陸（world/continent）的相容契約

Type: research
Status: resolved
Blocked by: 無

## Question

後續地下城分支切自 `main`（`8faaf33`），而連續大陸規劃在 `world/continent`（`34063ea`）與 `world/explicit-entrances`（`b17986d`）平行演進。本票彙整兩條線的接口契約，確保之後合併時衝突最小。

## Findings

### 1. 四座地下城的外部接點對照

依據 `games/ember-realm-world/.scratch/world-continent/spec.md`（`34063ea`）：

| 地下城 | `main`（線性世界）接點 | `world/continent`（連續大陸）接點 | 改造設計必須預留的相容性 |
| --- | --- | --- | --- |
| **熄火礦坑**（`mine` / `shaft` / `core`） | `wastes` ↔ `mine` ↔ `keep` | 荒原東塊南側 ↔ `mine`；另一端接山脊東側、灰冠堡西門外（仍在荒原東塊） | 維持 1F 雙口貫通主路；兩端 `portal.to/arrival` 集中於地圖邊緣，未來合併只改目標圖與落腳點座標 |
| **熄燈聖殿**（`temple` + 新增樓層） | `canyon` ↔ `temple` ↔ `port` | 焦風峽谷最南端 ↔ `temple`；**南門封閉（純地監，不再通往引燈港）** | 在 `main` 保留南門為獨立「南端水門玄關」，與主殿與下樓口動線解耦；未來合併只需刪 portal 並補牆 |
| **逆潮水道**（`sluice` + 可能的 `cistern`） | `dock` ↔ `sluice` ↔ `tower` | 折桅船塢東南角 ↔ `sluice`；**與回燈塔相通的門保留** | 維持兩個外部接點都在 1F（或明確記錄樓層），內部擴建不改變對外角色 |
| **回燈塔**（`tower` + 新增頂層） | `sluice` ↔ `tower` | 折桅船塢西側棧橋 ↔ `tower`；**與逆潮水道相通的門保留** | 1F 預留西側／北側雙口空間，未來併大陸時只需補接 `dock` 西側棧橋 portal |

### 2. 明確入口（`world/explicit-entrances` `b25b4fe`）契約

`b25b4fe` 在 `GameMap` 新增當地座標欄位 `entrance`，並修改 `checkWorld`：
- 每張非據點的練功地圖都必須明確宣告 `entrance`（當地座標）。
- `checkWorld` 擋下沒有入口、不可通行、落在切換點或從出入落腳點走不到的地圖。
- `entranceTiles` 與舊存檔搬移改讀 `entrance`，不再依賴「離起點隔幾張圖」或 `portals` 陣列順序。
- **本分支準則**：後續四座改造時，每一張重構／新增的地下城地圖都在規劃與實作中明確寫出單一入口座標；若 `b25b4fe` 尚未併入 `main`，可在 `GameMap` 採用相同欄位名 `entrance`（或等併入後直接接上），避免命名分叉。

### 3. 存檔格局版本欄位隔離

- 存檔 `saveVersion` 維持 `8`，不升版。
- 既有欄位：`experienceCurveVersion = 2`、`dungeonLayoutVersion = 2`（僅管第一座地城 `dungeon`/`crypt`/`vault`）。
- 大陸線將新增：`continentLayoutVersion`（僅管 7 張重畫野外圖）。
- 本線提案新增：四座各自獨立的選填欄位（`mineLayoutVersion`、`templeLayoutVersion`、`sluiceLayoutVersion`、`towerLayoutVersion`），彼此與 `dungeonLayoutVersion`、`continentLayoutVersion` 完全獨立判斷，避免合併時互相覆蓋或重複搬遷。
- 各座共享 `layoutMoveNotice?: true`（只要有任何一個遷移移動了角色位置就設為 `true`）。

### 4. 合併衝突最小化準則

1. **不動戶外地圖地形與尺寸**：只調整與該座地下城直接相連的 `portal` 落腳點（若連落腳點都不用動則零改動）。
2. **保留既有地圖 id 與重生計時 id**：`mine`、`shaft`、`core`、`temple`、`sluice`、`tower`，以及 `mine-boss`、`temple-boss`、`sluice-boss`、`tower-boss` 和全部化身獵物的 `timerId`（`hunt-*`）一律不改。
3. **不動 `src/data/zones.ts` 的等級段、綁定據點與怪物清單**；只有新增樓層時才在對應區的 `maps` 陣列附加新 `mapId`。

## Answer

已確認四座地下城與 `world/continent`（`34063ea`）及 `world/explicit-entrances`（`b17986d`）的完整接口契約。後續 Wave 1–4 規劃與實作皆須遵守上述四項準則。
