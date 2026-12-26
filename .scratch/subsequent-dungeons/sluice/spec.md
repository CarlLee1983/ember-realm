# 逆潮水道改成天堂地監規模：兩層水閘迷宮、石砌水閘屋下樓口與深閘閥室

Status: ready-for-agent

決策來源：[map.md](../map.md)、[01-shared-architecture-and-save-migration.md](../issues/01-shared-architecture-and-save-migration.md)、[04-sluice-plan.md](../issues/04-sluice-plan.md) 與 [06-continent-compatibility-contract.md](../issues/06-continent-compatibility-contract.md)。

## Problem Statement

逆潮水道（60–65 級，危險區，綁定引燈港）目前為單層 `36×40` 的開放水域＋廢牆＋銅邊支渠地圖：

- 全層只有 4 種一般怪（淺 2：`moss-lizard`、`whistle-conch`；深 2：`tide-caller`、`gear-guard`）與首領 `valve-colossus`（`sluice-boss`，無化身獵物），淺深怪與首領擠在同一張小圖，缺乏「往下深入」的層次感。
- `src/render/map-decor.ts`（`channelInlays('sluice')`、`landmark('sluice')`）、`src/core/coast-travel.test.ts`、`src/render/watercourse.test.ts` 與 `e2e/coast.spec.ts` 存在寫死座標耦合。
- 尚未支援 `entrance` 明確入口欄位與獨立存檔格局遷移欄位 `sluiceLayoutVersion`。

## Solution

逆潮水道保留既有地圖 id `sluice`，新增 2F `cistern`（深閘閥室），擴建為 **2 層水閘迷宮（`80×80 / 64×64`）**：

- **1F 逆潮水道（`sluice`，80×80）**：保留海岸水域 `~`＋外海＋銅邊支渠（`channelInlays('sluice')`）＋水閘 `floodgate` 等地標（留在 `coastMaps`，不進 `underground` 或洞窟管線）。北端接折桅船塢、南端接回燈塔，皆維持雙欄出入口（含 `dock → sluice` 危險區警示）。寬 4–6 主堤道（中間鋪 2 格路面）全程避開主動怪視野（`> 2` 格）。淺處 2 種怪（`moss-lizard`、`whistle-conch`）以 2–3 隻小群、彼此留空分佈於東西側分流渠平台與閘台。通往 2F `cistern` 的 2×3 `stairsDown: true` 下樓口北側築一座 4 格寬石砌水閘屋牆（`#`，僅該處啟用 `hasMasonry` 並納入 `stairwell.ts` 嵌牆石階），走近 8 格內看得見才標示；通往下樓口動線零圍毆瓶頸（落腳點零驚動、過路點同時鎖定 `<= 2`）。
- **2F 深閘閥室（`cistern`，64×64，新圖）**：進入 `underground` + `silhouetteFloors` 全石磚剪影管線，`floorTheme('cistern') = 'sluice'`（官網 `catalog.ts`／`journey.ts` 與底圖直接複用 `maps/sluice.png`）。僅放純深處 2 種一般怪（`tide-caller`、`gear-guard`，總數 `>= 12` 隻）與首領 `valve-colossus`（`sluice-boss` 重生計時 id 不變）。西南／南側 2 格上樓口（`up>sluice`）接雙線內渠環廊（至少兩條獨立路線，上樓口到首領前室約 75–90 步，死路 10 秒內回岔路），東北對角配置 **`8×8` 前室 → 寬 4 長 6 直廊 → 石拱門（`boss-arch`） → `14×14` 首領閥廳（中間淨空至少 10 格寬，無一般怪與阻擋物，足夠躲避半徑 3 的「閘心噴流」）**。室內水道改以 `paintInteriors` 的銅邊暗水溝鑲線（`channelInlays('cistern')`）＋ `dungeonFloor` 積水反光表現，不埋 `~` 水格。色票基調採深海青石磚＋濕潤青銅鑲線＋暗橘閥爐微光（`cisternGrade`）。

全案比照 Wave 2 **不新增任何 `public/` 原圖**、不新增怪物種類／裝備、不改 60–65 等級段、不放寬 `balance-targets.ts` 窗口。舊存檔維持 `saveVersion = 8`，新增獨立選填欄位 `sluiceLayoutVersion = 1`，只搬移一次舊 `sluice` 的角色、地上道具與記點至 1F 入口。

## User Stories

### 規模、找路與動線

1. 身為趕路的玩家，我想 1F `dock ↔ tower` 主堤道（寬 4–6、中間鋪 2 格路面）全程避開主動怪視野，好讓我安全帶傭兵往返船塢與回燈塔。
2. 身為探索的玩家，我想 1F 通往 2F `cistern` 下樓口的路線沒有主動怪圍毆瓶頸（落腳點零驚動、過路點同時鎖定 `<= 2`），並能在東西兩側支渠與閘台分群打怪。
3. 身為第一次來的玩家，我想 1F 嵌進石砌水閘屋的 2×3 下樓口走近 8 格內看得見才標示在小地圖與世界地圖，從 2F 走上來時自動算找到。
4. 身為深入 2F 的玩家，我想在 2F 深閘閥室擁有至少兩條獨立的內渠環廊路線（75–90 步抵達前室），且死路 10 秒內回得到岔路。

### 怪物與首領戰

5. 身為 60–62 級的玩家，我想 1F 逆潮水道集中淺處 2 種怪（苔背蜥、銅哨螺），每群 2–3 隻且彼此留空。
6. 身為 62–65 級的玩家，我想 2F 深閘閥室只放深處精銳 2 種怪（引潮師、斷齒衛，總數 `>= 12` 隻）與首領閘心巨像，且首領離上樓口最遠。
7. 身為挑戰首領的玩家，我想穿過 8×8 前室、寬 4 長 6 直廊與石拱門進入 14×14 首領閥廳，並在淨空至少 10 格寬的場地穩定躲開半徑 3、前搖 2 秒的「閘心噴流」。
8. 身為換層的玩家，我想每個樓梯口落腳點都在主動怪視野之外，且返程尋路不會斜步踩回下樓傳送點。

### 外觀與效能

9. 身為玩家，我想 1F 保留開放海面、銅邊支渠與水閘地標的海岸辨識度，並在下樓口北側看見一座紮實的石砌水閘屋嵌入石階；2F 則呈現深海青石磚、濕潤青銅暗水溝、積水反光與暗橘閥爐微光的半地下氛圍。
10. 身為玩家，我想在 80×80 的水道與 64×64 的閥室走動依然順暢（DPR 1／2 皆 `>= 48.5 fps`）。

### 舊進度、相容與維護

11. 身為把角色留在舊 `sluice` 的玩家，我想改版後出現在 1F 入口，裝備、首領倒數與傭兵契約都保留，且訊息欄提示一次。
12. 身為未來合併 `world/continent` 的維護者，我想 `dock` 與 `tower` 兩個對外接點維持於 1F 邊緣，且不改動 `dock`／`tower` 地形與尺寸（僅必要時更新 `portal.arrival`）。
13. 身為查官網的玩家，我想逆潮水道攻略反映兩層結構與閘心巨像首領戰提示，不含硬編碼座標，且圖鑑圖片經 `floorTheme('cistern')` 正確對應 `sluice`。

## Implementation Decisions

### 樓層與格局

| 層 | 地圖 id | 大小 | 路程目標（240 ms/步） | 外觀路線 |
| --- | --- | --- | --- | --- |
| 1F 逆潮水道 | `sluice` | 80×80 | 北口到南口約 78–100 步；北口到下樓口安全／可繞過 | `coastMaps` 開放水域 `~`＋銅邊支渠＋石砌水閘屋嵌牆下樓口 |
| 2F 深閘閥室 | `cistern`（新） | 64×64 | 上樓口到首領前室約 75–90 步；至少兩條獨立環廊路線 | `underground`＋`silhouetteFloors` 深海青石磚＋銅邊暗水溝＋石拱門 |

- **1F 外部接點與水閘屋下樓口**：北端 2 格接 `dock`、南端 2 格接 `tower`（保留 `dock → sluice` 危險區警示）。2×3 `stairsDown: true` 下樓口北側築 4 格寬石砌水閘屋實牆（`#`），僅該處走 `hasMasonry` 並納入 `stairwell.ts` 嵌牆石階（避免 `doorAt` 重疊畫出三組樓梯）；南北兩端非嵌牆出口維持原樣。
- **明確入口與防迴圈**：兩張圖皆明確填寫 `GameMap.entrance`。室內 `Pathfinder` 使用 `avoidPortals: false`，上樓 `arrival` 往南北出口的最短路不可斜步踩回 `stairsDown` 傳送點。
- **保留既有識別**：不改 `sluice` id、`sluice-boss` 重生計時 id，以及 `src/data/zones.ts` 的等級段（60–65）、綁定據點（`port`）與怪物清單；僅在 `sluice.maps` 附加 `{ mapId: 'cistern' }`。
- **外部鄰圖**：`dock-map.ts` 與 `tower-map.ts` 僅允許更新通往 `sluice` 的 `portal.arrival` 座標，不動任何地形與尺寸。

### 怪物配置（不新增怪物種類或化身獵物）

| 層 | 一般怪物（共 4 種） | 首領 |
| --- | --- | --- |
| 1F `sluice` | 淺處 2 種：`moss-lizard`（苔背蜥）、`whistle-conch`（銅哨螺） | 無（移至 2F） |
| 2F `cistern` | 深處 2 種：`tide-caller`（引潮師，射程 5）、`gear-guard`（斷齒衛），總數 `>= 12` 隻 | `valve-colossus`（閘心巨像，`sluice-boss`） |

- **1F 怪群與安全距離**：四種水道怪皆為 `aggressive`、`sightRange: 2`、`idlePatrol: false`。1F 主堤道（`dock ↔ tower`）全程距離所有主動怪 `> 2` 格；往 2F 下樓口過路點同時鎖定 `<= 2`；所有出入口與落腳點零驚動。生成點兩兩切比雪夫距離 `>= 3`。
- **2F 首領閥廳**：東北對角配置 `8×8` 前室 → 寬 4 長 6 直廊 → 石拱門 → `14×14` 首領閥廳（中間淨空至少 10 格寬，無一般怪與阻擋物）；三區均無一般怪且首領離上樓口最遠。

### 舊進度搬移（維持 `saveVersion = 8`）

- 新增獨立選填頂層欄位 `sluiceLayoutVersion?: 1`（`src/core/save.ts` 驗證、`src/core/snapshot.ts` 輸出）。
- 讀入缺 `sluiceLayoutVersion` 的存檔時，呼叫共用 `relocateLayout(save, gear.world, relaidSluice)`（`relaidSluice = new Set(['sluice'])`），將舊 `sluice` 的角色、地上道具與記點搬至 `sluice.entrance`（保留剩餘時間與首領倒數），完成後寫入 `sluiceLayoutVersion = 1`。
- 角色有移動才設 `layoutMoveNotice = true`。與 `dungeonLayoutVersion`、`mineLayoutVersion`、`templeLayoutVersion`、`experienceCurveVersion` 完全獨立判斷。

### 視覺與素材策略（不新增 `public/` 原圖）

- `src/render/floors.ts`：`underground` 與 `silhouetteFloors` 加入 `'cistern'`（**不加 `'sluice'`**）；`floorTheme` 將 `'cistern'` 對應回 `'sluice'`。
- `src/render/map-decor.ts`：`hasMasonry` 支援 `'sluice'` 的 `'building'`（水閘屋牆）；隨 1F 新格局重放 `channelInlays('sluice')` 與 `landmark('sluice')`；新增 `channelInlays('cistern')` 繪製 2F 室內銅邊暗水溝鑲線。
- `src/render/dungeon-terrain.ts`、`src/render/graded-texture.ts`、`src/render/vault-look.ts`、`src/render/ambient.ts`：補齊 `'cistern'` 色票（深海青石磚＋濕潤青銅鑲線＋暗橘閥爐微光）與 `cisternGrade`（最終微調經工單 02 樣張審閱拍板）。
- `src/render/stairwell.ts`：`floors` 加入 `'sluice'` 練功區兩層（1F `down>cistern` 與 2F `up>sluice` 嵌牆石階）。
- `src/render/boss-arch.ts`、`src/render/map-layer.ts`：於 `bossArches` 新增 `'cistern'`，首領主道複用 `paintVaultRoad`。
- **不新增任何 `public/` 原圖資產**。

### 平衡校準

- 驗收門檻：六職業在 `sluice`（60–65 級）的「練過等級段」與「湊齊目標裝備」3 種子與 10 種子平均各落在 1 到 1.5 小時，並通過執燈者下界、變身卷軸上界組與首領史詩窗口。
- 禁止放寬 `src/data/balance-targets.ts` 窗口或 `seedCapFactor`。
- 禁止將 `BALANCE_REPORT=1` 與 `-t <區>` 合用；單區細項統計請用一次性 `node --input-type=module` Vite SSR 腳本量測。

## Testing Decisions

1. **核心入口**
   - 新增 `sluice.test.ts`、`cistern.test.ts`：兩層無孤島、1F 主堤道零主動怪視野、往 2F 過路點同時鎖定 `<= 2`、下樓口 8 格找到才標示、上樓 `arrival` 防迴圈、2F 截斷任一走道仍可抵達首領前室且深處全在 2F、首領最遠＋淨空 10 格寬可躲「閘心噴流」。
   - 更新 `coast-travel.test.ts`、`overland.test.ts`、`expedition.test.ts`、`wildlife-content.test.ts`、`town.test.ts`（總圖數 23→24）。
2. **存檔與名冊**
   - `save.test.ts`、`resume-effects.test.ts`、`save-dungeon-layout.test.ts`、`persistence/dungeon-layout.test.ts`：驗證 `sluiceLayoutVersion` 搬移、二次讀入不重搬、與既有格局／經驗曲線版本獨立、名冊各自提示。
3. **畫面層**
   - 更新 `watercourse.test.ts`（外海取樣座標隨地圖尺寸）、`dungeon-terrain.test.ts`、`brick-scan.test.ts`、`stairwell.test.ts`、`boss-arch.test.ts`、`vault-look.test.ts`、`map-decor.test.ts`、`portal-door.test.ts`、`official/catalog.test.ts`。
4. **瀏覽器與效能量測**
   - E2E：`e2e/coast.spec.ts`、`e2e/old-progress.spec.ts`、`e2e/stairs.spec.ts`、`e2e/official-*`。
   - `tools/measure/walk-fps.spec.ts`：擴充 `sluice` 與 `cistern` 的 DPR 1／2 幀率與畫布記憶體（門檻 `>= 48.5 fps`）。
   - Mac 啟動器素材白名單測試：`python3 -B -m unittest discover -s tools`。
5. **平衡回歸**
   - 3 種子：`pnpm run test:balance -t 逆潮水道`；10 種子：`pnpm run test:balance-full -t 逆潮水道`；首領：`balance-boss-all.slow.test.ts -t 逆潮水道`。

## Out of Scope

- 新增怪物種類、裝備、首領新招式、化身獵物或改動 60–65 等級段。
- 新增 `public/` 美術原圖。
- 洞窟烘焙或改動 `dock`／`tower` 地形與尺寸。
- 回燈塔的實作（Wave 4）。
- 地圖迷霧、樓層傳送捷徑或迷宮內商人。

## Further Notes

- 關聯工單：`issues/01-sluice-tests-and-save-migration-seam.md` 到 `issues/08-sluice-final-acceptance.md`。
- 用語遵循 `GLOSSARY.md`。
