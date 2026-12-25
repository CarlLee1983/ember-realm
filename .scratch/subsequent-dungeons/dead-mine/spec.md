# 熄火礦坑改成天堂地監規模：三層礦洞、礦軌混用與熔核首領房

Status: needs-triage

決策來源：[map.md](../map.md)、[01-shared-architecture-and-save-migration.md](../issues/01-shared-architecture-and-save-migration.md)、[02-dead-mine-plan.md](../issues/02-dead-mine-plan.md) 與 [06-continent-compatibility-contract.md](../issues/06-continent-compatibility-contract.md)。

> [!NOTE]
> 本規格草案預設採用 `issues/02` 的推薦方案（保留 3 層擴大為 96×96 / 96×96 / 72×72）與 `issues/01` 的獨立選填格局版本欄位（`mineLayoutVersion`）。待使用者確認拍板後，將 `Status:` 改為 `ready-for-agent` 再進入實作。

## Problem Statement

熄火礦坑（21–27 級，危險區，綁定餘燼渡）雖然已經分成三層，但尺寸仍停留在早期小圖規格：

- `mine` 只有 `28×52`、`shaft` 只有 `36×36`、`core` 只有 `34×34`，走起來更像幾條短通道而非大型礦坑地監。
- 下樓口在沒有探索壓力的距離內就看得到，缺乏在彎曲礦道中找路的體驗。
- 外觀尚未用上第一座地城已完成的離線烘焙天然洞窟、混用石門框、牆後剪影與嵌牆石階拱門。
- 官網手寫攻略 `src/official/region-advice.ts` 還殘留硬編碼座標 `（25, 3）`。

## Solution

熄火礦坑維持既有的三個地圖 id（`mine`、`shaft`、`core`），全面擴建為大型三層地監：

- **1F 熄火礦坑（`mine`，96×96）**：天然礦洞（暖棕土岩＋木礦車＋晶簇）。保留一條好認的南北主路，主動怪視野與巡邏不觸及主路；兩側環狀迷宮大廳放 6 種表層淺處怪群，另有 3 隻化身獵物各佔獨立死路。下樓口要走近看到才標示。
- **2F 深井礦軌（`shaft`，96×96）**：石砌礦軌前段＋深井洞窟後段混用（複用 `caveFloors.gates` 與 `cave-zone.ts`，冷藍晶脈色調）。前段放中階淺處 3 種，後段放深處 3 種，嚴守深處比淺處離入口遠；1 隻化身獵物佔獨立死路；下樓口同樣找到才標示。
- **3F 熔核監工層（`core`，72×72）**：全玄武岩石磚＋青銅爐線＋牆後剪影（`silhouetteFloors`）。放 4 種純深處精銳與 1 隻化身獵物偏室；上樓口對角為 8×8 前室 → 寬 4 長 6 直廊 → 石拱門 → 14×14 首領房，坐鎮「熄火監工」。

練功節奏維持 21–27 級，練過等級段與湊齊目標裝備各約 1 到 1.5 小時。舊存檔角色、地上道具與記點只搬移一次到同層入口。

## User Stories

### 規模與找路

1. 身為玩家，我想在寬敞的礦道與彎曲長牆間探索，好讓我覺得走進一座深不見底的廢棄礦坑。
2. 身為趕路的玩家，我想 1F 有一條好認的南北主路且沿途不會被主動怪追，好讓我能安全往返兩端出口。
3. 身為探索的玩家，我想 2F 深井礦軌有多條環狀路線，截斷任一條走道仍找得到替代路，且死路 10 秒內回得到岔路。
4. 身為第一次來的玩家，我想 1F 與 2F 的下樓口走近 8 格內看得見才標示在小地圖與世界地圖，好讓找路有成就感。
5. 身為有多個角色的玩家，我想每個角色各自記錄找到過哪些下樓口，從下層走上來時自動算找到。

### 樓層、怪群與獵物

6. 身為 21–23 級的玩家，我想在 1F 大廳遇到表層 6 種怪群，而且打一群不會引來另一群。
7. 身為 23–25 級的玩家，我想在 2F 前段遇到煤節蜈蚣、礦脈花與軌道幽車，往後段深入才遇到盲眼鑽工、愚金衛士與礦井哭女。
8. 身為 25–27 級的玩家，我想在 3F 面對礦脈巨像、餘火礦工、磁石巨口與噬岩巨蜈的單隻或成對挑戰，並有足夠空間躲避噬岩巨蜈的直線穿刺。
9. 身為挑戰首領的玩家，我想經過前室與直廊遠遠看到熄火監工，並在淨空 10 格寬的 14×14 鍛廳裡有空間躲開半徑 4 的「斷脈震爆」。
10. 身為尋找變身卷軸的玩家，我想 5 隻化身獵物（璃螳、暮狸、骷髏弓手、鎏螯、象翎）各自獨佔死路或偏室，不擋在最短路上。
11. 身為換層的玩家，我想每個樓梯口落腳點都在主動怪視野與巡邏範圍之外，好讓我換層時能先準備。

### 外觀與效能

12. 身為玩家，我想 1F 是暖棕土岩的天然礦洞，2F 前段是石砌礦軌、後段過渡成冷藍晶脈洞窟，3F 是玄武岩石磚與青銅爐線，三層氣氛各自鮮明。
13. 身為玩家，我想上下樓口嵌在斜牆裡、3F 牆後仍看得到角色剪影、大型物件與場景光影一致。
14. 身為玩家，我想放滿怪物的 96×96 礦坑走動依然順暢（不低於地城四層驗收門檻 48.5 fps）。

### 舊進度、文件與維護

15. 身為把角色留在舊礦坑裡的玩家，我想改版後出現在同層入口，裝備、任務、首領倒數都保留，且訊息欄提示一次。
16. 身為查官網的玩家，我想圖鑑與攻略不再出現過時的硬編碼座標 `（25, 3）`，路線與遊戲一致。
17. 身為維護者，我想礦坑測試改從地圖資料查位置，未來併入 `world/continent` 時只需調整 1F 邊緣接點。

## Implementation Decisions

### 樓層與格局

| 層 | 地圖 id | 大小 | 路程目標（240 ms/步） | 外觀路線 |
| --- | --- | --- | --- | --- |
| 1F 熄火礦坑 | `mine` | 96×96 | 北口到南口約 90–110 步；北口到下樓口約 120–145 步 | 天然礦洞（`caveFloors.mine`） |
| 2F 深井礦軌 | `shaft` | 96×96 | 上樓口到下樓口約 125–160 步；至少兩條獨立路線 | 混用：石砌礦軌前段＋冷藍洞窟後段（`caveFloors.shaft` + `gates`） |
| 3F 熔核監工層 | `core` | 72×72 | 上樓口到首領房門口約 80–95 步 | 玄武岩石磚＋青銅爐線＋`silhouetteFloors` |

- 走道一律寬 4，1F 主路寬 6、中間鋪 2 格道路。
- 保留三個地圖 id 與 `mine-boss` 重生計時 id，不改動 `zones.ts` 的等級段與綁定據點。
- 1F 與 2F 下樓口標記 `stairsDown: true`，沿用 `src/core/stairs.ts` 的 `foundStairs` 與 `stairsSightRange = 8`。
- 1F 兩端外部接點集中在地圖邊緣：在 `main` 維持 `wastes` ↔ `mine` ↔ `keep`；未來合併 `world/continent` 時僅調整南口 `portal.to/arrival` 接至荒原東塊灰冠側。

### 怪物與獵物配置

| 層 | 怪物種類 | 化身獵物（獨立死路／偏室） |
| --- | --- | --- |
| 1F `mine` | 淺處 6 種：`mine-worm`、`glare-bat`、`quartz-mole`、`canary-ghost`、`brine-newt`、`pit-weaver` | `glass-mantis`（璃螳）、`shade-civet`（暮狸）、`bone-archer`（骷髏弓手） |
| 2F `shaft` | 前段淺處 3 種：`coal-centipede`、`ore-bloom`、`rail-haunt`；後段深處 3 種：`blind-driller`、`pyrite-knight`、`shaft-mourner` | `gilt-carapace`（鎏螯） |
| 3F `core` | 純深處 4 種：`vein-colossus`、`ember-miner`、`lodestone-maw`、`rock-centipede` | `ivory-quill`（象翎） |

- 不新增怪物種類；每隻的數值、重生時間、經驗、金幣與掉寶先不變，等平衡校準（工單 07）量完再決定。
- 任何一群的視野加巡邏範圍，碰不到另一群地盤、1F 主路、樓梯口落腳點、首領房／直廊／前室與獵物死路。
- 2F 嚴守所有深處怪離入口的步數大於所有淺處怪。
- 3F 保留足夠寬敞的走廊讓噬岩巨蜈的直線 4 格穿刺與預警清晰可見，且首領房（14×14，中間淨空 10 格寬）、直廊（寬 4 長 6）、前室（8×8）不放一般怪。

### 舊進度搬移（維持 `saveVersion = 8`）

- 依 [01-shared-architecture-and-save-migration.md](../issues/01-shared-architecture-and-save-migration.md)，新增選填欄位 `mineLayoutVersion?: 1`（與 `dungeonLayoutVersion`、`continentLayoutVersion` 完全獨立）。
- 讀入缺 `mineLayoutVersion` 的存檔時，角色、地上物品與記點只要位於 `mine`、`shaft`、`core`，一律搬移到該層明確入口，保留剩餘時間；搬完補上 `mineLayoutVersion = 1`。
- 若角色有移動，設 `layoutMoveNotice = true`（與多角色名冊相容），進入世界時提示一次。

### 外觀烘焙

- 複用 `src/data/caves.ts` 與 `tools/bake-caves.mjs`，新增 `mine`（全洞窟，暖棕岩土）與 `shaft`（`gates` 混用，冷藍晶脈）。
- 複用 `src/render/floors.ts` 的 `silhouetteFloors`、`src/render/stairwell.ts`、`src/render/boss-arch.ts`、`src/render/gate-frame.ts` 與 `src/render/graded-texture.ts`。
- 若需要新原圖素材，一律走專案指定的 `imagegen` 並登記進 `docs/assets.md`。

### 平衡校準

- 沿用既有平衡機器人與 `balance-bot-time.ts`（區分從鎮上走回獵場時間）。
- 驗收門檻：六職業在 `dead-mine` 的「練過等級段」與「湊齊目標裝備」10 種子平均各落在 1 到 1.5 小時；日常調整先跑 3 種子。

## Testing Decisions

1. **核心入口**
   - 三層相連且無孤島；1F 主路全程不被主動怪追；2F 截斷任一走道仍到得了下樓口；2F 深處全部遠於淺處；3F 首領離入口最遠；5 隻獵物可達且不擋路；樓梯口落腳點安全。
   - 下樓口 8 格內看得見才標示、隔牆不算、從下層上來算。
   - 位置依怪物種類／出口從地圖資料查，不寫死座標（新增 `mine.test.ts`、`shaft.test.ts`、`core.test.ts` 比照地城四層）。
2. **存檔讀入與名冊**
   - `mine`/`shaft`/`core` 各自的角色、地上物品與記點搬至入口；第二次讀入不再搬；與 `dungeonLayoutVersion` 互不干擾；名冊中後選的角色仍看到提示；首領與獵物倒數保留。
3. **畫面層**
   - `cave-shape.test.ts`、`cave-rock.test.ts`、`cave.test.ts`、`brick-scan.test.ts` 涵蓋新增的洞窟與剪影樓層。
4. **瀏覽器**
   - 1F/2F 下樓口探索、三層上下樓、首領房進場、官網圖鑑與攻略無舊座標。
5. **量測**
   - DPR 1 與 DPR 2 走動幀率與記憶體（門檻 ≥ 48.5 fps）。
   - 六職業 3 種子與 10 種子平衡回歸。

## Out of Scope

- 新增怪物種類、裝備、首領招式或改動 21–27 等級段。
- 戶外地圖（`wastes`、`keep`）的格局改動（屬於 `world/continent`）。
- 熄燈聖殿、逆潮水道、回燈塔的實作（Wave 2–4）。
- 地圖迷霧、樓層傳送捷徑或迷宮內商人。

## Further Notes

- 關聯工單：`issues/01-mine-tests-and-save-migration-seam.md` 到 `issues/10-mine-final-acceptance.md`。
- 用語遵循 `GLOSSARY.md`（怪群、主路、記點、歸途戒指、場景切換點、首領生成點、下樓口、練功區）。
