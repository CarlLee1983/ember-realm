# Map：依天堂架構重新設計世界地圖

Label: wayfinder:map

## Destination

把一條線串起來的世界改成天堂式的連續大陸（據點為樞紐、野外連通、地監掛在據點旁、多條路線）所需的決策全部定案，可以直接交給 `/to-spec`；另有使用者試走並認可的大陸白模。正式地圖、美術與平衡的實作不在這張地圖裡。

## Notes

- 每個 session 先讀 `AGENTS.md`、`docs/adr/0004-borrow-lineage-structures-high-rate-pacing.md` 與 `GLOSSARY.md`。只借大陸的組織方式（樞紐村莊、環狀野外、村旁地監、多條路線）；地形輪廓、地名與相對位置原創，不照描天堂的大陸圖。
- 沒有特別理由就照天堂的做法，不逐項問使用者；只在偏離天堂、牴觸 ADR 或研究查不到時才問。
- 內容全留，只改「世界怎麼擺、怎麼連」：不新增怪物與裝備，等級段不動；可以新增據點或把一區拆成多張圖。
- 現況以 `src/data/zones.ts` 為準（2026-12-25 查）：四個據點（爐火鎮、餘燼渡、灰冠堡、引燈港）、十二個練功區、1–70 級；`AGENTS.md` 寫的八區三據點已過期，文件同步留給實作階段。
- 連續戶外沿用 `src/core/overland.ts` 的縫合機制擴成二維，不換引擎；它現在把八張戶外圖疊成 86×290 格的空間（主線寬約 40，風鳴高地在右側）。
- 地城四層迷宮（`.scratch/dungeon-scale/`）原樣保留，當作爐火鎮旁的地監；地城線的工單 18–30 在 `feat/dungeon-scale` 進行中，這張圖的規劃階段不碰 `src/data/`。
- 舊存檔要能繼續玩，角色、裝備與進度保留。
- grilling 票同時呼叫 `grilling` 與 `domain-modeling`；prototype 票呼叫 `prototype`，另參考專案技能 `hd2d-world-builder`（只取布局與動線）與 `level-design`。
- 工作區：分支 `world/continent`，worktree `/Users/carl/Dev/Carl/GameRepo/games/ember-realm-world`，從 `combat-feel/bow-and-cast-marks` 切出。

## Decisions so far

- [天堂大陸的世界結構](issues/01-classic-world-structure.md)：約 12 村，起點島加一塊網狀大陸；樞紐村接 3 到 4 處、偏遠村接 1 處，每村掛 0 到 2 座地監，相鄰兩村共用野外；鄰村步行 3 到 6 分鐘。Ember 缺樞紐、共用野外與同等級多去處；道路數與船班查不到。
- [二維大陸跑不跑得動](issues/02-engine-capacity-continent.md)：撐得住，430×290 與現況同為約 220 fps，每步耗時只跟怪物數有關；300×300 以內不必為效能改程式。白模之前要先把 `overland.ts` 寫死的原點表、兩條北接南的接道與兩處補地形改成資料。

## Not yet specified

- 世界地圖畫面（`src/atlas.ts`）怎麼呈現二維大陸、引路怎麼跨多條路線：等分區與路網定了才問得準。現況一區一頁，沒有整塊大陸的總覽（見「二維大陸跑不跑得動」）。
- 各練功區的地圖要不要重畫、放大或改形狀去配合鄰接：等白模走過才知道。
- 等級任務、任務 NPC、招募官與獵物（`src/data/hunts.ts`）的位置要不要跟著搬。
- 野外的散怪、巡邏與區界：兩區在連續戶外相鄰時怪會不會越界、低等路段的安全。
- 官網圖鑑的地點頁與旅程頁怎麼跟著改。
- 這次重排值不值得一份 ADR（線性改大陸）：等分區定案時判斷。

## Out of scope

- 新增怪物、裝備與練功區，調整等級段：要加內容另開一張圖。
- 地城內部的格局：已由「地城改成天堂地監的規模」定案。
- 正式地圖、美術、平衡與程式的實作：由後續 spec 承接。
