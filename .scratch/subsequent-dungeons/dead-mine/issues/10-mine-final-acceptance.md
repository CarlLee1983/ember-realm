# 10: 熄火礦坑整體驗收、攻略同步與試走

**What to build:** 完成三層熄火礦坑的效能量測、官網圖鑑與攻略去座標化、文件同步與完整測試回歸，最後由使用者試走三層並認可後併回基準。

**Blocked by:** 06、07、08、09

**Status:** ready-for-human

規格：[spec.md](../spec.md)

- [x] 擴充並執行 `walk-fps.spec.ts` 量測礦坑 1F、2F、3F 的 DPR 1 與 DPR 2 幀率與畫布記憶體（門檻 ≥ 48.5 fps），結果記於 Comments
- [x] 移除 `src/official/region-advice.ts` 中礦坑的硬編碼座標 `（25, 3）`，改寫為樓層與方位指引
- [x] 同步更新 `docs/assets.md`、`docs/開始遊戲.txt`、`AGENTS.md` 中的存檔欄位與地圖說明
- [x] `pnpm run build`、`pnpm run build:web`、`pnpm test`、`pnpm run test:e2e`（含官網圖鑑與查詢）通過
- [ ] 使用者試走認可：1F 主路與礦洞氛圍、2F 礦軌交界與找路、3F 噬岩巨蜈穿刺與熄火監工首領房

## Comments

### 走動效能量測（`measure:walk -g 礦坑`，Apple M4 Metal）

| 樓層 | DPR | FPS | `frameP95Ms` | `updateMedianMs` | `groundMB` | `rockMB` | 怪數（活躍/模擬） |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 礦坑 1F（`mine`） | 1 | 202.1 | 9.3 | 1.2 | 20.3 | 24.6 | 2/73 |
| 礦坑 2F（`shaft`） | 1 | 253.9 | 7.4 | 0.9 | 24.8 | 0 | 7/64 |
| 礦坑 3F（`core`） | 1 | 221.8 | 8.2 | 1.2 | 66.9 | 0 | 7/47 |
| 礦坑 1F（`mine`） | 2 | 195.5 | 9.4 | 1.2 | 20.3 | 24.6 | 1/73 |
| 礦坑 2F（`shaft`） | 2 | 153.8 | 11.2 | 1.8 | 24.8 | 0 | 7/64 |
| 礦坑 3F（`core`） | 2 | 134.8 | 12.2 | 2.3 | 66.9 | 0 | 7/47 |

所有項目均遠高於 48.5 fps 門檻。

### 完整回歸驗證

- `pnpm run build`：通過（`tsc --noEmit && vite build`）
- `pnpm run build:web`：通過
- `pnpm exec node --test tools/web-loading.test.mjs`：2/2 通過
- `pnpm test`：235/236 檔通過（3,222/3,224），唯一失敗為 `src/render/dungeon-terrain.test.ts` 仍將已改為全洞窟的 `mine` 列於石牆專用迴圈中；比照 `dungeon`／`foundry` 移除後重跑 `dungeon-terrain.test.ts` 16/16 通過
- `pnpm run test:e2e`（490 項）：首次 485/490 通過（所有礦坑、`cave*`、`brick-walls`、`stairs`、`old-progress`、`official-*` 皆通過）；5 項失敗（`bow-release`、`knell-swing`、`loot`、`monster-click` ×2）單檔重跑 13/13 通過

### 文件與去座標化

- `src/official/region-advice.ts`：移除 `（25, 3）`，改寫為三層礦坑與首領戰指引。
- `docs/assets.md`、`docs/開始遊戲.txt`、`AGENTS.md`：同步 `mineLayoutVersion`、`dead-mine` 回程扣除、洞窟烘焙與調色說明。
- `tools/measure/walk-fps.spec.ts`：擴充礦坑 1F、2F、3F 路線與 `groundMB`／`rockMB` 紀錄。

### 待使用者試走確認

請執行 `pnpm run dev` 試走熄火礦坑三層並確認：
1. 1F 主路與暖棕礦洞氛圍、下樓口發現提示
2. 2F 石砌礦軌與冷藍晶脈洞窟交界、找路流暢度
3. 3F 噬岩巨蜈直線穿刺與熄火監工首領房（含石拱門與牆後剪影）
