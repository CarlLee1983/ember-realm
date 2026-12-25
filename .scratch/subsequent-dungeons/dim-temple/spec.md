# 熄燈聖殿改成天堂地監規模：三層全石磚聖殿、南門玄關解耦與殘燼聖壇

Status: ready-for-agent

決策來源：[map.md](../map.md)、[01-shared-architecture-and-save-migration.md](../issues/01-shared-architecture-and-save-migration.md)、[03-dim-temple-plan.md](../issues/03-dim-temple-plan.md) 與 [06-continent-compatibility-contract.md](../issues/06-continent-compatibility-contract.md)。

## Problem Statement

熄燈聖殿（41–50 級，危險區，綁定灰冠堡）是目前全遊戲最擁擠的單層地下城：

- `temple` 只有 `28×52`，卻同時塞了 **16 種一般怪、1 隻首領、10 隻四階化身獵物**，以及六職業 41 級任務收集目標 `dead-wick`。
- 外觀仍靠 `src/render/dungeon-terrain.ts` 的 `partitions()` 繪製橫排廢牆（`ruin`），尚未升級為 `underground` + `silhouetteFloors` 石磚剪影管線，也缺乏嵌牆上下樓口與首領房石拱門。
- 1F 南側通往引燈港的門與主殿混在一起，尚未預留未來併入 `world/continent` 時「封閉南門轉純地監」的獨立邊界。

## Solution

熄燈聖殿保留既有地圖 id `temple`，新增 `sanctum` 與 `altar`，全面擴建為 **3 層全石磚聖殿迷宮（`96×96 / 96×96 / 72×72`）**：

- **1F 熄燈聖殿・外殿（`temple`，96×96）**：柱廊大廳＋環狀偏堂，全石磚＋剪影（暮紫灰金＋冷燭）。北端接焦風峽谷、南端保留獨立可封閉的「南端水門玄關」接引燈港；寬 6 主路（中間鋪 2 格路面）全程避開主動怪視野與巡邏。放 6 種淺處怪（`dead-wick` 掉落怪 `lamp-golem`、`ash-priest` 集中在此）與 4 隻淺處化身獵物偏龕死路；下樓口在另一側深處，走近 8 格內看得見才標示。
- **2F 暗燭迴廊（`sanctum`，96×96）**：環狀迴廊＋左右翼禮拜堂，全石磚＋剪影（暗青灰石板＋幽藍燭光）。至少兩條獨立路線，截斷任一條走道仍到得了下樓口，死路 10 秒內回岔路。前段放 2 種淺處怪與 1 隻淺處獵物，後段放 4 種深處怪與 2 隻深處獵物，嚴守所有深處離入口遠於所有淺處；下樓口同樣找到才標示。
- **3F 殘燼聖壇（`altar`，72×72）**：對稱內殿，全石磚＋剪影（黑曜金箔＋暗紅餘燼）。放 4 種純深處精銳與 3 隻深處獵物密殿（將四階傳奇 `harbor-bulwark` 從 `hunts.ts` 的 `shallow` 移出）。上樓口對角建 **8×8 前室 → 寬 4 長 6 直廊 → 石拱門 → 14×14 殘燼聖壇（中間淨空 10 格寬）**，坐鎮「熄燈大祭司」。

練功節奏維持 41–50 級，練過等級段與湊齊目標裝備各約 1 到 1.5 小時。舊存檔維持 `saveVersion = 8`，新增獨立選填欄位 `templeLayoutVersion = 1`，只搬移一次舊 `temple` 的角色、地上道具與記點至 1F 入口。

## User Stories

### 規模與找路

1. 身為玩家，我想在寬敞的石柱廊與對稱偏堂之間探索，好讓我覺得走進一座莊嚴龐大的熄燈聖殿。
2. 身為趕路的玩家，我想 1F 有一條好認的寬主路直通南北兩門且沿途不被主動怪追，好讓我安全往返焦風峽谷與引燈港。
3. 身為探索的玩家，我想 2F 暗燭迴廊有多條環狀路線，截斷任一條走道仍找得到替代路，且死路 10 秒內回得到岔路。
4. 身為第一次來的玩家，我想 1F 與 2F 的下樓口走近 8 格內看得見才標示在小地圖與世界地圖，好讓找路有成就感。
5. 身為有多個角色的玩家，我想每個角色各自記錄找到過哪些下樓口，從下層走上來時自動算找到。

### 樓層、怪群與獵物

6. 身為 41 級進場的玩家，我想在 1F 外殿就能遇到守燈傀儡與灰燼祭司並收集 10 枚 `dead-wick`，不必深入 2F 或 3F 才能解完等級任務。
7. 身為 41–44 級的玩家，我想在 1F 面對 6 種淺處怪群（守燈傀儡、灰燼祭司、蠟面侍僧、詠歌蛾、鏡中靈、經珠蛇），而且打一群不會引來另一群。
8. 身為 44–47 級的玩家，我想在 2F 前段遇到合唱顱與雪石獒，深入後段才遇到殮衣舞者、竊聖匿刃、覆鐘力士與蝕月書吏。
9. 身為 47–50 級的玩家，我想在 3F 內殿面對熄燈騎士、殘燼巨靈、玉壇獅鷲與墮翼石像鬼的精銳編組。
10. 身為挑戰首領的玩家，我想穿過 8×8 前室、寬 4 長 6 直廊與石拱門進入 14×14 殘燼聖壇，並在淨空 10 格寬的場地躲開熄燈大祭司半徑 4、前搖 2 秒的「熄燈長夜」。
11. 身為尋找四階變身卷軸的玩家，我想 10 隻化身獵物分層疏散在獨立偏龕／禮拜堂／密殿死路（1F 4 隻、2F 3 隻、3F 3 隻），不擋在最短路上，且原重生計時 id 不變。
12. 身為換層的玩家，我想每個樓梯口落腳點都在主動怪視野與巡邏範圍之外，且返程尋路不會誤踩回下樓口。

### 外觀與效能

13. 身為玩家，我想三層聖殿全部升級為石磚牆與牆後剪影，並以「暮紫灰金＋冷燭」「暗青灰石板＋幽藍燭光」「黑曜金箔＋暗紅餘燼」明確區分層次。
14. 身為玩家，我想上下樓口嵌進斜牆、3F 首領聖壇入口立有石拱門，大型物件透過 `gradedTexture` 調和色溫而不突兀。
15. 身為玩家，我想在放滿怪物的 96×96 石磚聖殿走動依然順暢（不低於地城／礦坑驗收門檻 48.5 fps）。

### 舊進度、文件與維護

16. 身為把角色留在舊 `temple` 的玩家，我想改版後出現在 1F 入口，裝備、任務、首領與獵物倒數都保留，且訊息欄提示一次。
17. 身為未來合併 `world/continent` 的維護者，我想 1F 南端水門玄關與主殿及下樓口動線解耦，屆時只需刪 2 格南門切換點並補 2 格牆就能轉成純地監。
18. 身為查官網的玩家，我想聖殿攻略反映三層結構、任務與首領戰提示，且不含硬編碼座標。

## Implementation Decisions

### 樓層與格局

| 層 | 地圖 id | 大小 | 路程目標（240 ms/步） | 外觀路線 |
| --- | --- | --- | --- | --- |
| 1F 熄燈聖殿・外殿 | `temple` | 96×96 | 北口到南門約 90–110 步；北口到下樓口約 120–145 步 | 全石磚＋剪影（暮紫灰金＋冷燭） |
| 2F 暗燭迴廊 | `sanctum`（新） | 96×96 | 上樓口到下樓口約 125–160 步；至少兩條獨立路線 | 全石磚＋剪影（暗青灰石板＋幽藍燭光） |
| 3F 殘燼聖壇 | `altar`（新） | 72×72 | 上樓口到首領房門口約 80–95 步 | 全石磚＋剪影（黑曜金箔＋暗紅餘燼）＋石拱門 |

- **走廊與主路**：一般走道寬 4；1F 主路寬 6、中間鋪 2 格路面。每張圖明確填寫 `GameMap.entrance`。
- **南端水門玄關（相容 `world/continent`）**：1F 南側通往 `port` 的 2 格切換點獨立為一段短玄關，與主殿巡邏及下樓口動線解耦；合併連續大陸時僅移除南門 2 格 `portal` 並補 2 格實牆即可轉為純地監。
- **樓口探索與傳送防迴圈**：1F 與 2F 的 2×3 嵌牆下樓口設 `stairsDown: true`（沿用 `src/core/stairs.ts` 的 `foundStairs` 與 `stairsSightRange = 8`）。室內 `Pathfinder` 使用 `avoidPortals: false`，**所有上樓落腳點（`arrival`）不可讓往下一出口的最短路踏回下樓傳送點**，須在 `temple.test.ts` 與 `sanctum.test.ts` 加入迴歸斷言。
- **保留既有識別**：不改 `temple` id、`temple-boss` 重生計時 id、全部 `hunt-*` 的 `timerId`，以及 `src/data/zones.ts` 的等級段（41–50）與綁定據點（`ashen-keep`）；僅在 `dim-temple.maps` 依序附加 `{ mapId: 'sanctum' }`、`{ mapId: 'altar' }`。
- **外部戶外圖**：只允許更新 `canyon-map.ts` 與 `port-map.ts` 通往 `temple` 的 `portal.arrival` 座標，不動任何戶外地形或尺寸。

### 怪物與化身獵物配置（不新增怪物種類）

| 層 | 一般怪物（共 16 種） | 化身獵物（共 10 隻，獨立死路／密殿） |
| --- | --- | --- |
| 1F `temple` | 淺處 6 種：`lamp-golem`、`ash-priest`、`wax-acolyte`、`psalm-moth`、`mirror-wisp`、`pearl-serpent` | 淺處 4 隻：`iron-stupa`（鐵塔）、`moon-horn`（月角）、`banyan-heart`（榕心）、`mirror-moon`（鏡魄） |
| 2F `sanctum` | 前段淺處 2 種：`choir-skull`、`marble-hound`；後段深處 4 種：`shroud-dancer`、`relic-thief`、`bell-titan`、`eclipse-scribe` | 前段淺處 1 隻：`ember-marksman`（赤羽神射）；後段深處 2 隻：`saffron-tiger`（赤紋）、`sun-plume`（日翎） |
| 3F `altar` | 純深處 4 種：`dimlight-knight`、`cinder-giant`、`altar-griffin`、`fallen-gargoyle` ＋首領 `dimlight-highpriest` | 深處 3 隻：`cinder-titan`（燼巨）、`frost-werewolf`（霜牙狼王）、`harbor-bulwark`（港灣盾將，傳奇） |

- **`src/data/hunts.ts` 的 `shallow` 集合同步**：須將 `harbor-bulwark` 移出 `shallow` 集合，使 3F 嚴守「純深處」不變式；其餘 9 隻分類與現況一致（1F 4 隻＋2F `ember-marksman` 為 `shallow`，2F `saffron-tiger`／`sun-plume` 與 3F 3 隻皆為 `deep`）。
- **`dead-wick` 任務道具**：維持現狀不變，僅由 `lamp-golem` 與 `ash-priest` 掉落（`ratio: 0.25`），兩者集中於 1F 外殿；`src/data/quests.ts` 任務對話與 `killsWindow`（20–80）完全不動。
- **距離與安全不變式**：
  - 任何一群主動怪的視野加巡邏範圍，碰不到其他怪群地盤、1F 主路、樓梯口落腳點、南端水門玄關、3F 首領區（前室／直廊／聖壇）與獵物死路。
  - 2F 嚴守所有 `deep`（含深處獵物）離入口的步數大於所有 `shallow`（含 `ember-marksman`）。
  - 3F 首領區對角配置為 **8×8 前室 → 寬 4 長 6 直廊 → 石拱門 → 14×14 殘燼聖壇（中間淨空 10 格寬）**，三區均無一般怪且首領離入口最遠。

### 舊進度搬移（維持 `saveVersion = 8`）

- 依 [01-shared-architecture-and-save-migration.md](../issues/01-shared-architecture-and-save-migration.md)，新增獨立選填頂層欄位 `templeLayoutVersion?: 1`（`src/core/save.ts` 驗證、`src/core/snapshot.ts` 輸出）。
- 讀入缺 `templeLayoutVersion` 的存檔時，呼叫既有共用函式 `relocateLayout(save, gear.world, relaidTemple)`（`relaidTemple = new Set(['temple'])`），將舊 `temple` 的角色、地上道具與記點搬至 `temple.entrance`（保留剩餘時間），完成後寫入 `templeLayoutVersion = 1`。
- 角色有移動才設 `layoutMoveNotice = true`（多角色名冊各自保留提示）。
- 維持 `migrateTempleExit` 處理 `experienceCurveVersion === undefined` 的更舊存檔，並與 `dungeonLayoutVersion`、`mineLayoutVersion`、`experienceCurveVersion` 完全獨立判斷，於單元測試覆蓋交互順序。

### 視覺與素材策略（全石磚，不走洞窟烘焙）

- 三層皆加入 `src/render/floors.ts` 的 `underground` 與 `silhouetteFloors`。
- 移除 `src/render/dungeon-terrain.ts` 的 `partitions()` 廢牆函式與 `if (id === 'temple') return partitions(map, id)` 分支，改納入 `floorIds`、`floorPalettes`、`wallGlaze`、壁龕（`niche`）與環境光暈。
- 大型物件與牆面全部沿用既有原圖，經 `src/render/graded-texture.ts` 新增 `templeGrade`、`sanctumGrade`、`altarGrade` 調色（保留燈罩與火焰自發光區），**不新增任何 `public/` 原圖資產**（避免觸動 Mac 啟動器素材白名單）。
- 三層色票基準（最終微調經工單 02 樣張審閱拍板）：
  - 1F `temple`：暮紫灰金＋冷燭
  - 2F `sanctum`：暗青灰石板＋幽藍燭光
  - 3F `altar`：黑曜金箔＋暗紅餘燼
- 複用 `src/render/stairwell.ts`（`dim-temple` 三層嵌牆樓口，1F 南北邊緣出口不嵌牆）、`src/render/boss-arch.ts`（`altar` 首領聖壇石拱門）、`src/render/vault-look.ts` 與 `src/render/map-decor.ts`；清理 `src/render/ambient.ts` 中已可由 `underground.has(id)` 涵蓋的 `'temple'` 特判。

### 平衡校準

- 驗收門檻：六職業在 `dim-temple`（41–50 級）的「練過等級段」與「湊齊目標裝備」10 種子平均各落在 1 到 1.5 小時，並通過執燈者下界、變身卷軸上界組與首領史詩窗口。
- 校準順序：若僅因從灰冠堡走回獵場導致原始平均超過 1.5 小時，先比照 `dungeon`／`dead-mine` 將 `'dim-temple'` 加入 `balanceTargets.returnTripDeductedZones` → 調整怪群疏密 → 最後才考慮微調經驗或掉率。
- **腳本陷阱提醒**：切勿將 `BALANCE_REPORT=1` 與 `-t <區>` 合用（`afterAll` 會強制重跑全部 12 區）；單區詳細耗時統計請改用獨立腳本直接呼叫 `runBalanceBot`。

## Testing Decisions

1. **核心入口**
   - 新增 `temple.test.ts`、`sanctum.test.ts`、`altar.test.ts`：三層無孤島、1F 主路全程不被主動怪追、南端水門玄關解耦、2F 截斷任一走道仍可抵達下樓口且深處皆遠於淺處、3F 純深處且首領最遠＋淨空 10 格寬、10 隻獵物可達且不擋路、下樓口 8 格內找到才標示、所有上樓 `arrival` 不踩回下樓傳送點。
   - 更新 `expedition.test.ts`、`wildlife-content.test.ts`、`hunts.test.ts`（總圖數 21→23、獵物分布圖集含 `sanctum`/`altar`、`cinder-titan` 改查 `altar`）。
2. **存檔與名冊**
   - `save.test.ts`、`resume-effects.test.ts`、`save-dungeon-layout.test.ts`、`persistence/dungeon-layout.test.ts`：驗證 `templeLayoutVersion` 搬移、二次讀入不重搬、與 `migrateTempleExit`／`dungeonLayoutVersion`／`mineLayoutVersion` 獨立、名冊各自提示。
3. **畫面層**
   - 更新 `dungeon-terrain.test.ts`（移除舊 `temple` 廢牆分支，納入新石磚層）、`brick-scan.test.ts`、`stairwell.test.ts`、`boss-arch.test.ts`、`vault-look.test.ts`、`map-decor.test.ts`、`veins.test.ts`。
4. **瀏覽器與效能量測**
   - E2E：`brick-walls.spec.ts`、`stairs.spec.ts`、`old-progress.spec.ts`、`official-*`。
   - `tools/measure/walk-fps.spec.ts`：擴充 `temple`、`sanctum`、`altar` 的 DPR 1／2 幀率與畫布記憶體（門檻 ≥ 48.5 fps）。
   - Mac 啟動器素材白名單測試：`python3 -B -m unittest discover -s tools`。
5. **平衡回歸**
   - 3 種子：`pnpm run test:balance -t 熄燈聖殿`；10 種子：`pnpm run test:balance-full -t 熄燈聖殿`；首領：`balance-boss-all.slow.test.ts -t 熄燈聖殿`。

## Out of Scope

- 新增怪物種類、裝備、首領新招式或改動 41–50 等級段。
- 新增 `public/` 美術原圖（含聖殿專屬擺設新圖）。
- 洞窟烘焙（`tools/bake-caves.mjs`）或戶外地圖地形重畫。
- `dead-wick` 掉率、掉落怪物或 `quests.ts` 任務對話修改。
- 逆潮水道與回燈塔的實作（Wave 3–4）。
- 地圖迷霧、樓層傳送捷徑或迷宮內商人。

## Further Notes

- 關聯工單：`issues/01-temple-tests-and-save-migration-seam.md` 到 `issues/09-temple-final-acceptance.md`。
- 用語遵循 `GLOSSARY.md`（怪群、主路、記點、歸途戒指、場景切換點、首領生成點、下樓口、練功區）。
