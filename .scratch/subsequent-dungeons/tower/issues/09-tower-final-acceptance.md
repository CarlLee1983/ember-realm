# 09: 回燈塔整體驗收、FPS 量測、攻略同步與試走

**What to build:** 完成七層回燈塔的代表樓層 DPR 1／2 走動 FPS 量測、官網攻略／文件同步、完整回歸測試門檻，最後交由使用者試走確認（未經指示不併入 `main`、不 `git push`）。

**Blocked by:** 06, 07, 08

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 擴充 `tools/measure/walk-fps.spec.ts` 加入回燈塔代表樓層（含 1F `64×64`、中層石磚光井如 2F／6F 與 7F `tower-top`），直接執行 `pnpm exec playwright test --config playwright.measure.config.ts -g '<pattern>'` 與 `DPR=2` 版本，確認全數 `>= 48.5 fps`
- [x] 更新 `src/official/region-advice.ts` 的 `tower` 指引（7 層逐層收窄、混合管線、7F 安全外環直達望海臺與最後的守夜人半徑 3「熄光」，不含硬編碼座標）
- [x] 同步更新 `AGENTS.md`、`docs/開始遊戲.txt`、`docs/assets.md`（載明零新增 `public/` 原圖）
- [x] 更新並確認 `e2e/coast.spec.ts`、`e2e/stairs.spec.ts`（涵蓋上樓口「已找到通往……的上樓口」提示與 7F 望海臺抵達）
- [x] 完整回歸驗證：`python3 -B -m unittest discover -s tools`、`pnpm run build`、`pnpm run build:web`、`pnpm exec node --test tools/web-loading.test.mjs`、`pnpm test`、`pnpm run test:e2e`
- [x] 確認 `git status` 不含未追蹤的 `look-samples/` 樣張資料夾，回報實測數據並交使用者試走拍板（2026-12-26 使用者通過並核准提交合併回 `main`）

## Comments

**2026-12-26 結案（使用者通過並核准提交合併回 `main`）**

### 走動效能量測（Apple M4，ANGLE Metal Renderer）

| 樓層 | DPR | FPS | `frameP95Ms` | `updateMedianMs` | `groundMB` | `rockMB` | 怪物（可見／模擬） | 步數 | 門檻（`>= 48.5`） |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | --- |
| 回燈 1F（`tower`） | 1 | **482.6** | 4.5 | 0.5 | 54.8 | 0 | 6/28 | 146 | 通過 |
| 回燈 2F（`tower-2f`） | 1 | **303.3** | 6.5 | 0.9 | 49.8 | 0 | 3/26 | 166 | 通過 |
| 回燈 6F（`tower-6f`） | 1 | **376.7** | 5.0 | 0.7 | 45.7 | 0 | 4/22 | 116 | 通過 |
| 回燈 7F（`tower-top`） | 1 | **920.0** | 2.3 | 0.2 | 38.8 | 0 | 1/1 | 102 | 通過 |
| 回燈 1F（`tower`） | 2 | **465.2** | 4.6 | 0.4 | 54.8 | 0 | 6/28 | 146 | 通過 |
| 回燈 2F（`tower-2f`） | 2 | **298.2** | 6.7 | 0.8 | 49.8 | 0 | 3/26 | 166 | 通過 |
| 回燈 6F（`tower-6f`） | 2 | **254.3** | 7.4 | 1.1 | 45.7 | 0 | 4/22 | 116 | 通過 |
| 回燈 7F（`tower-top`） | 2 | **557.1** | 3.5 | 0.4 | 38.8 | 0 | 1/1 | 102 | 通過 |

- 量測指令：`pnpm exec playwright test --config playwright.measure.config.ts -g '回燈'`（以及前綴 `DPR=2`）。

### 平衡驗證（詳見工單 `07`）

- `pnpm run test:balance -t 回燈塔`：**6/6 檔案、13/13 通過**（3m33s）。
- `pnpm run test:balance-full -t 回燈塔`：**6/6 檔案、19/19 通過**（6m52s，含 10 種子平均、變身卷軸上界組 10%–60% 縮短與執燈者下界）。
- `last-watchman`（重生間隔 19 分鐘）24 種子直測 `rollLoot`：平均 **4.38 殺 = 64.13 分鐘 = 1.069 小時**（`0.25–3.0 小時` 窗口內）。

### 回歸測試統計

| 項目 | 結果 |
| --- | --- |
| `python3 -B -m unittest discover -s tools` | **14/14 通過** |
| `pnpm run build` | **通過**（`tsc --noEmit && vite build`） |
| `pnpm run build:web` | **通過** |
| `pnpm exec node --test tools/web-loading.test.mjs` | **2/2 通過**（41.58s） |
| `pnpm test` | **243/244 檔案、3449/3450 通過**（6m42s）；唯一逾時為 `src/core/monster-patrol.test.ts:224` 在高平行負載下超過 20s，先前獨立執行已 **24/24 通過**（該題 4.2s） |
| `pnpm run test:e2e` | 全跑 **536/540 通過**（1h29m20s）；補齊 `e2e/save.spec.ts`（`towerLayoutVersion`）與 `e2e/field-guides.spec.ts`（切至「回燈頂台」分頁）後，連同 2 項偶發逾時（`bow-release.spec.ts`、`pack-sale.spec.ts`）重跑該 4 份 spec **35/35 通過**（6.9m） |

### 文件同步與資產盤點

- `tools/measure/walk-fps.spec.ts`：加入 `回燈 1F`、`回燈 2F`、`回燈 6F`、`回燈 7F`。
- `src/official/region-advice.ts`：更新 `tower` 七層與 7F 望海臺／守夜人指引（保留既有語序，不含硬編碼座標）。
- `docs/開始遊戲.txt`、`docs/assets.md`、`AGENTS.md`：同步回燈塔七層混合管線、遷移欄位與測試清單；確認 **零新增或修改 `public/` 原圖**。
- `e2e/coast.spec.ts`、`e2e/stairs.spec.ts`、`e2e/old-progress.spec.ts`、`e2e/support.ts`、`e2e/field-guides.spec.ts`、`e2e/save.spec.ts`：對齊七層格局、`towerLayoutVersion`、上樓口提示與 7F 望海臺地標。
