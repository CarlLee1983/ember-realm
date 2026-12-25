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
- 地城四層迷宮（`.scratch/dungeon-scale/`）原樣保留，當作爐火鎮旁的地監；地城線的工單 18–30 已於 2026-12-25 併入 main（`c1a4aa9`，尚未發版），本分支也已併入（`7c8e1d9`）；這張圖的規劃階段不碰 `src/data/`。
- 舊存檔要能繼續玩，角色、裝備與進度保留。
- grilling 票同時呼叫 `grilling` 與 `domain-modeling`；prototype 票呼叫 `prototype`，另參考專案技能 `hd2d-world-builder`（只取布局與動線）與 `level-design`。
- 工作區：分支 `world/continent`，worktree `/Users/carl/Dev/Carl/GameRepo/games/ember-realm-world`，從 `combat-feel/bow-and-cast-marks` 切出。

## Decisions so far

- [天堂大陸的世界結構](issues/01-classic-world-structure.md)：約 12 村，起點島加一塊網狀大陸；樞紐村接 3 到 4 處、偏遠村接 1 處，每村掛 0 到 2 座地監，相鄰兩村共用野外；鄰村步行 3 到 6 分鐘。Ember 缺樞紐、共用野外與同等級多去處；道路數與船班查不到。
- [二維大陸跑不跑得動](issues/02-engine-capacity-continent.md)：撐得住，430×290 與現況同為約 220 fps，每步耗時只跟怪物數有關；300×300 以內不必為效能改程式。白模之前要先把 `overland.ts` 寫死的原點表、兩條北接南的接道與兩處補地形改成資料。
- [大陸的分區與據點位置](issues/03-continent-regions-and-settlements.md)：維持四個據點、各成一個「地域」；餘燼渡是樞紐，接爐火鎮（北）、灰冠堡（東南）、引燈港（西南海岸），爐火鎮與灰冠堡另有東側野外相連成三角。河與山脊分界，鄰接邊長短差不超過 1.6 倍。
- [起點與海路](issues/04-start-and-sea-route.md)：不做起點島，爐火鎮仍是起點；海岸四區是大陸西南一角、陸路接餘燼渡。另加一條航線（餘燼渡 ↔ 引燈港），買船票就能搭、不必先到訪，沒有船艙地圖與船班。
- [練功區落在大陸哪裡](issues/05-zones-on-the-continent.md)：據點綁定不變；七區在戶外、五區是旁支地監或塔；鏽蝕荒原拆成東西兩塊；七張野外圖重畫，怪物維持現有密度；ADR 0005 已寫。
- [據點之間的路網](issues/06-road-network.md)：三條官道以餘燼渡為中心，主動怪碰不到路上的人；爐火鎮 ↔ 灰冠堡是有風險的東側小徑；沒有必經的地監；鄰接據點 20 到 40 秒。
- [回城、死亡重生與傳送怎麼綁據點](issues/08-return-death-teleport.md)：規則不改，道路算穿過的那一區；傳送費維持看目的地；船票低於 600。
- [舊存檔的位置怎麼搬](issues/09-old-save-position.md)：地圖 id 全保留，只有七張重畫的野外圖把角色、地上道具與記點搬到該區入口一次；存檔版本維持 8。
- [平衡機器人與整程回歸怎麼走](issues/10-balance-on-nonlinear-world.md)：照等級段排順序，走步數最短且不越級的路；七區重跑按區平衡，發布前跑全部。
- [大陸總覽與引路](issues/11-atlas-and-guidance.md)：世界地圖加「大陸」頁；引路走最短路並繞開越級區，與機器人共用找路。
- [任務、獵物與區界的怪物怎麼跟著搬](issues/12-quests-prey-and-borders.md)：居民與任務不動；獵物與首領留在原區、沿用 id、重新找位置；巡邏不越界、追擊可以。
- [官網圖鑑與旅程頁怎麼跟著改](issues/13-official-site.md)：資料自動跟隨；手寫攻略改掉經聖殿進港的走法，不再寫戶外座標。
- [大陸白模](issues/07-continent-whitebox.md)：使用者認可，格局與大小照白模（230×224 格）；相鄰據點 23 到 36 秒，最長是最短的 1.57 倍；不加中途小城鎮。

## Not yet specified

目前沒有。

## Out of scope

- 新增怪物、裝備與練功區，調整等級段：要加內容另開一張圖。
- 地城內部的格局：已由「地城改成天堂地監的規模」定案。
- 正式地圖、美術、平衡與程式的實作：由後續 spec 承接。
