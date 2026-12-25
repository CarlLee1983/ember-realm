# 24: 引路照選定的路線走

**What to build:** 玩家使用引路時，角色真的照最短又不越級的路走，不會穿過引路剛避開的區。沒有別的路時照樣帶路，但先說明會經過哪一區、幾級。

**Blocked by:** 16（共用找路：算步數、避開越級區）

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 引路與平衡機器人共用票 16 的找路（`guide.ts` 的 `planGuide` 只呼叫 `findRoute`；`balance-bot-route.test.ts`）
- [x] 移動指令能帶著引路選定的路線限制；一般點地面移動不受影響（「同世界的一般移動仍走幾何最短路」「一般點 NPC 仍走幾何最短路」）
- [x] 低等角色有兩條路時，實際走過的格子不進入越級區（「低等角色有長短兩條路時…」「點 NPC 引路…」「挨打停頓後…」）
- [x] 必須越級時，提示寫明練功區名稱與等級段，再由玩家決定出發（「沒有別的路時照樣帶路…」、`labels.test.ts`、`e2e/guided-travel.spec.ts`）
- [x] 目的地在獨立場景時，仍一站一站引路；還沒找到的下樓口照舊不引路（「要穿過獨立場景時…」「這一站只能走沒找到的下樓口時不給引路」、`e2e/stairs.spec.ts`）
- [x] 引路不會自動搭船（依構造成立：`findRoute` 只走場景切換點，沒有航線資料；航線是票 26）
- [x] 不依賴正式大陸：以小型測試世界從核心入口驗移動，瀏覽器驗提示（`test-worlds.ts` 的 `detourWorld`、`guided-travel.test.ts`、`e2e/guided-travel.spec.ts`）

## Comments

做法：`move`／`interact` 加 `guided?: true`；核心用角色目前等級呼叫 `planGuide`（`src/core/guide.ts`，裡面是 `findRoute`），照回傳的格子走到第一個換場景的切換點。世界地圖的預覽線、提示與站名用同一個函式。`findRoute` 多回傳 `tiles`（戶外接道逐格補齊，只在找到終點時組出）。

重算點：玩家路徑只在指令與追擊時重算。引路移動靠 `walk` 照走不重算（硬直、控制狀態只暫停）；引路互動把 `chaseGoal` 設成 NPC 格，`chase` 沿用路徑；定時步行職業「同終點沿用舊路徑」對引路停用；改點別處、撿取、攻擊、瞄準技能、換圖照舊清掉路徑。存檔不存路徑。

實作時的判斷：

- 換場景的切換點當 `to.at` 時，不算目的地豁免。否則點「走向出口」時核心算的路會和整段路的前段不同。
- 「沒找到的下樓口」：先全部排除；走不到時，只保留目前空間的排除再找一次（沿用舊行為：下一站不必走沒找到的樓口就給引路，`e2e/field-guides.spec.ts` 地城逐層預覽依賴它）。
- 指定某格切換點當終點時，同一樓口的其他格當一般地面（和 `Pathfinder` 一致），否則廢爐鍛坊與沉鐘墓廊靠牆的樓口格走不到。
- `e2e/stairs.spec.ts` 一條斷言改為「目的地是該樓口任一格」：引路走最近的那一格，原本固定第一格。
- 世界地圖的路線文字改用 `findRoute` 的結果；沒有認得的路時顯示「目前沒有認得的路。」。
- 找不到路回新的拒絕原因 `no-route`。
- 製作追蹤的「走向」也是引路（審查後補上）：帶 `guided`，越級時那顆按鈕改成「仍要出發」再按才走；收合面板、換配方、換地圖就還原，同一串連點不算確認。
- `e2e/field-guides.spec.ts`「點擊地形圖的牆面不會移動」原本在 HEAD 就紅：期望值是寫死的 `{x:20,y:9}`，實際收到大陸座標 (102, 35)，即點下的當地格 (18, 9)；改由 `toWorld` 換算。

耗時：正式世界上一次 `planGuide` 約 1–45 毫秒（走不到時最長約 70 毫秒），預覽只在滑到新格子時算。

驗證：`pnpm exec tsc --noEmit` 通過；`pnpm test` 238 檔 3250 支全過。E2E 跑 `guided-travel`、`stairs`、`field-guides`、`world`、`old-progress`、`teleport`、`compact-companions`、`dungeon-habitats`（最後兩支與重跑時，46201 被另一條線占用超過十分鐘，改用暫時設定在 46224 跑自己的 server，設定已刪）：當時只有 `field-guides.spec.ts` 那一支失敗（見上）。審查後再跑 `guided-travel`、`field-guides`、`expedition`、`pack-sale`、`coast`、`quick-deposit`：44 支全過。`test:balance`、`test:slow`、全套 E2E 依指示未跑。
