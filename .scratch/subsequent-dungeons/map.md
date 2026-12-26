# Map：後續地下城改造（熄火礦坑、熄燈聖殿、逆潮水道、回燈塔）

Label: wayfinder:map

## Destination

將四座後續危險區地下城依序改造成符合各自體量與地貌定位的天堂地監／高塔規模：

1. **Wave 1：熄火礦坑**（`dead-mine`，21–27 級，餘燼渡）
2. **Wave 2：熄燈聖殿**（`dim-temple`，41–50 級，灰冠堡）
3. **Wave 3：逆潮水道**（`sluice`，60–65 級，引燈港）
4. **Wave 4：回燈塔**（`tower`，65–70 級，引燈港）

本規劃階段完成總體架構決策、與連續大陸分支（`world/continent`）的相容契約，以及 Wave 1（熄火礦坑）的 spec 與實作工單草案。所有決策經使用者審閱確認後，再分座進入實作。

## Notes

- **工作區與基準分支**：獨立 worktree `/Users/carl/Dev/Carl/GameRepo/games/ember-realm-dungeons`，分支 `dungeon/subsequent-dungeons`，已併回 Wave 1（熄火礦坑 `dead-mine`）並對齊 `main`（`547ede1`）。不更動 `games/ember-realm` 與 `games/ember-realm-world`。
- **每個 session 先讀**：`AGENTS.md`、`docs/adr/0004-borrow-lineage-structures-high-rate-pacing.md`、`GLOSSARY.md` 與 `docs/agents/issue-tracker.md`。只借天堂地監的規模、彎曲長牆、多岔路與上下樓口相距很遠的結構；路線、名稱與造型一律原創。
- **不變前提**：
  - 不新增怪物種類或裝備，各練功區等級段不動。
  - 練功節奏維持每區練過等級段與湊齊目標裝備各約 1 到 1.5 小時（預設倍率，六職業平均）。
  - 存檔版本維持 `8`，透過選填格局版本欄位做到舊進度只搬一次、角色／裝備／任務／重生倒數全保留。
  - 設計相容 `world/continent`（`34063ea`）與 `world/explicit-entrances`（`b17986d`），不改動戶外地圖本身。
- **既有可複用基礎設施**（已隨第一座地城四層落地於 `main`）：
  - 離線烘焙洞窟管線：`src/data/caves.ts` + `tools/bake-caves.mjs` + `src/render/cave-zone.ts`（支援全洞窟與門框混用）。
  - 石磚牆與剪影：`src/render/floors.ts`（`underground`、`silhouetteFloors`、`floorTheme`）、`src/render/silhouette.ts`、`src/render/brick-edge.ts`。
  - 嵌牆樓口與門拱：`src/render/stairwell.ts`、`src/render/boss-arch.ts`、`src/render/gate-frame.ts`（對應 `tools/bake-*.mjs`）。
  - 樓口探索機制：`src/core/stairs.ts`（`stairsDown`、`foundStairs`、8 格切比雪夫距離＋視線）。
  - 測試與平衡輔助：`src/core/test-places.ts`、`src/core/test-layout.ts`、`src/core/balance-bot-time.ts`（區分鎮上走回獵場時間）。
  - 畫面層鏡頭外裁切：已於工單 16 落地，可直接承接 96×96 與 72×72 大地圖。

### 四座後續地下城現況盤點（基準 `main` `8faaf33`）

| 順序 | 練功區 | 等級 | 綁定據點 | 現況地圖與尺寸 | 一般怪（淺／深） | 首領 | 化身獵物 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Wave 1 | 熄火礦坑（`dead-mine`） | 21–27 | 餘燼渡 | `mine` 28×52、`shaft` 36×36、`core` 34×34（3 層） | 16（9／7） | 熄火監工（`snuffed-overseer`） | 5 隻 |
| Wave 2 | 熄燈聖殿（`dim-temple`） | 41–50 | 灰冠堡 | `temple` 28×52（僅 1 層，廢牆分進） | 16（8／8） | 熄燈大祭司（`dimlight-highpriest`） | 10 隻 |
| Wave 3 | 逆潮水道（`sluice`） | 60–65 | 引燈港 | `sluice` 36×40（1 層，水域＋銅邊支渠） | 4（2／2） | 閘心巨像（`valve-colossus`） | 0 隻 |
| Wave 4 | 回燈塔（`tower`） | 65–70 | 引燈港 | `tower` 36×40（1 層，深淵＋雙環＋望海臺） | 4（2／2） | 最後的守夜人（`last-watchman`） | 0 隻 |

## Decisions so far

- **推進節奏**：四座一起納入總規劃，依序分座開工（熄火礦坑 → 熄燈聖殿 → 逆潮水道 → 回燈塔）。
- **基準與相容**：以 `main`（`8faaf33`）開獨立 worktree，設計上相容 `world/continent`（例如熄燈聖殿預留封南門、每張圖宣告明確入口、格局遷移欄位彼此獨立）。
- **作業流程**：沿用 `.scratch/dungeon-scale/` 的規劃流程，先建規劃地圖、決策票與 Wave 1 的 spec＋工單草案，使用者確認後才進實作。
- [跨座共用架構與存檔遷移](issues/01-shared-architecture-and-save-migration.md)：採四個獨立選填頂層欄位（`mineLayoutVersion` / `templeLayoutVersion` / `sluiceLayoutVersion` / `towerLayoutVersion`）、維持 `saveVersion = 8`、`GameMap` 支援與 `world/explicit-entrances` 一致的選填 `entrance?: Tile`、回燈塔上樓口納入 `foundStairs`。
- [Wave 1：熄火礦坑改造方案](issues/02-dead-mine-plan.md)：保留 3 層擴大為 `96×96 / 96×96 / 72×72`，維持既有地圖 id 與 `mine-boss` 計時 id。
- [Wave 2：熄燈聖殿改造方案](issues/03-dim-temple-plan.md)：拆 3 層石造聖殿 `96×96 / 96×96 / 72×72`，10 隻四階化身獵物分層疏散，1F 南門保留獨立可封閉玄關。
- **Wave 2 細節定案（2026-12-25）**：
  - 10 隻化身獵物採 **4 / 3 / 3** 分層：1F `temple`（`iron-stupa`、`moon-horn`、`banyan-heart`、`mirror-moon`，皆 `shallow`）、2F `sanctum`（前段 `ember-marksman` `shallow`；後段 `saffron-tiger`、`sun-plume` `deep`）、3F `altar`（`cinder-titan`、`frost-werewolf`、`harbor-bulwark` 皆 `deep`，將傳奇 `harbor-bulwark` 移出 `hunts.ts` 的 `shallow`）。
  - 六職業 41 級任務道具 `dead-wick` 掉落與分布維持不變（僅 `lamp-golem`、`ash-priest`，`ratio: 0.25`，集中於 1F 外殿）。
  - 3F 殘燼聖壇首領區為 **8×8 前室 → 寬 4 長 6 直廊 → 石拱門 → 14×14 聖壇（中間淨空 10 格寬）**。
  - 視覺採全石磚＋剪影（`underground` + `silhouetteFloors`），三層色票沿用既有素材經 `wallGlaze`／`floorPalettes`／`gradedTexture` 調色（1F 暮紫灰金＋冷燭、2F 暗青灰石板＋幽藍燭光、3F 黑曜金箔＋暗紅餘燼），不新增 `public/` 原圖。
- [Wave 3：逆潮水道改造方案](issues/04-sluice-plan.md)：2 層水閘迷宮 `80×80 / 64×64`，對外接點維持 1F。
- **Wave 3 細節定案（2026-12-25）**：
  - 1F `sluice`（`80×80`）保留在 `coastMaps`（開放水域 `~`＋外海＋銅邊支渠 `channelInlays`＋`floodgate` 地標），下樓口北側築 4 格寬石砌水閘屋牆（`#`，僅該處啟用 `hasMasonry` 並納入 `stairwell.ts` 嵌牆石階）；2F `cistern`（`64×64`）進 `underground` + `silhouetteFloors`，`floorTheme('cistern') = 'sluice'`；全案不新增 `public/` 原圖。
  - 1F `dock ↔ tower` 主堤道全程避開主動怪視野（`> 2` 格），往 2F 下樓口動線零圍毆瓶頸（落腳點零驚動、過路點同時鎖定 `<= 2`），淺處怪群（`moss-lizard`、`whistle-conch`）集中在東西側支渠與閘台。
  - 2F `cistern` 雙線內渠環廊（75–90 步）＋東北對角 **`8×8 前室 → 寬 4 長 6 直廊 → 石拱門 → 14×14 淨空閥廳`**，坐鎮「閘心巨像」（`sluice-boss`）。
  - 2F 室內水道改用 `paintInteriors` 銅邊暗水溝鑲線（`channelInlays('cistern')`）＋ `dungeonFloor` 積水反光（不埋 `~` 水格）；色票採深海青石磚＋濕潤青銅鑲線＋暗橘閥爐微光。
- **回燈塔樓層數（2026-12-25）**：定為**至少 7 層**，以 **7 層逐層收窄高塔（`64 → 60 → 56 → 52 → 48 → 44 → 40`，頂層 7F 保留望海臺與遠船點燈演出）** 為基準方案（詳見 [issues/05-tower-plan.md](issues/05-tower-plan.md)）。
- **Wave 4 細節定案（2026-12-26）**：
  - 維持既有 4 種一般怪與 `last-watchman`（`tower-boss` id 不變），65 級 `old-lens` 任務道具維持 4 怪皆掉；零新怪、零新 `public/` 原圖。
  - 混合管線：1F `tower`（`64×64`）與 7F `tower-top`（`40×40`）留在 `coastMaps` 露天瞰海（含 `aboveSea`）；2F–6F（`tower-2f`～`tower-6f`，`60×60`→`44×44`）進 `underground` + `silhouetteFloors`（塔內石磚剪影＋中空光井），逐層調色區分高度感。
  - 1F–6F 共 6 個上樓口全數納入 `foundStairs`（`stairsDown: true, stairsDirection: 'up'`），`stairs-found` 支援選填 `direction?: 'up' | 'down'` 並輸出「已找到通往〈樓層名〉的上樓口」；畫面樓梯與探索脫鉤（上行 2×1 `stairwell-up`、下行 2×3 `stairwell-down`）。
  - 雙對外入口（`sluice` 北側 2 格與未來 `world/continent` 的 `dock` 西側預留乾淨棧橋玄關）皆落於 1F。
  - 7F `tower-top` 設為純首領（0 一般怪，露天淨空 ≥ 10×10 高台、無 `boss-arch`）＋安全外環（距首領 `> 10` 格）直達 `towerLookout` 望海臺與遠船點燈回應演出。
- [與連續大陸（world/continent）的相容契約](issues/06-continent-compatibility-contract.md)：彙整四座地下城在 `main` 與 `world/continent` 的場景切換點、明確入口契約、存檔遷移欄位隔離與合併衝突最小化準則。

## Open / Next decisions（待使用者拍板）

- Wave 1–4 已全數實作、驗收並合併回 `main` 結案。

## Wave Specs

- [Wave 1：熄火礦坑 spec](dead-mine/spec.md)（工單 `01`–`10` 已於 2026-12-25 全數 `resolved`，含使用者試走認可）。
- [Wave 2：熄燈聖殿 spec](dim-temple/spec.md)（工單 `01`–`09` 全部結案）。
- [Wave 3：逆潮水道 spec](sluice/spec.md)（工單 `01`–`08` 全部結案）。
- [Wave 4：回燈塔 spec](tower/spec.md)（工單 `01`–`09` 全部結案）。

## Out of scope

- 新增怪物種類、裝備、首領新招式或改動練功區等級段。
- 戶外地圖重畫、官道／小徑與航線（屬於 `world/continent`）。
- 第一座地城四層（`dungeon`、`foundry`、`crypt`、`vault`）的再度修改。
- 走過才顯示的地圖迷霧、樓層傳送捷徑或迷宮內商人。
- 歸途戒指、死亡懲罰與掉裝保留時間規則的改動。
