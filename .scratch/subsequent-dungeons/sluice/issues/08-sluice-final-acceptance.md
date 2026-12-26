# 08: 逆潮水道整體驗收、攻略同步與試走

**What to build:** 完成兩層逆潮水道的 DPR 1／2 走動效能量測、官網攻略與文件同步、完整測試回歸，最後經使用者試走認可。

**Blocked by:** 05, 06, 07

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 擴充 `tools/measure/walk-fps.spec.ts` 加入 `sluice` 與 `cistern` 路線，量測 DPR 1／2 幀率與畫布記憶體（門檻 `>= 48.5 fps`）
- [x] 更新 `src/official/region-advice.ts` 的 `sluice` 指引（兩層結構、1F 主堤安全動線、2F 深閘閥室與閘心巨像半徑 3「閘心噴流」，無硬編碼座標）
- [x] 同步更新 `AGENTS.md`、`docs/開始遊戲.txt`、`docs/assets.md`（確認無新增未列管素材）
- [x] 完整回歸驗證：`python3 -B -m unittest discover -s tools`、`pnpm run build`、`pnpm run build:web`、`pnpm exec node --test tools/web-loading.test.mjs`、`pnpm test`、`pnpm run test:e2e`
- [x] 使用者試走認可（2026-12-26 使用者明確同意提交；未經要求不併入 `main` 或 `git push`）

## Comments

**2026-12-26 結案（使用者同意提交）**

### 走動效能量測（Apple M4，ANGLE Metal Renderer）

| 樓層 | DPR | FPS | `frameP95Ms` | `updateMedianMs` | `groundMB` | `rockMB` | 怪物（可見／模擬） | 步數 | 門檻（`>= 48.5`） |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | --- |
| 水道 1F（`sluice`） | 1 | **657.2** | 2.8 | 0.3 | 79.8 | 0 | 1/40 | 168 | 通過 |
| 閥室 2F（`cistern`） | 1 | **262.3** | 6.8 | 1.0 | 54.8 | 0 | 7/37 | 170 | 通過 |
| 水道 1F（`sluice`） | 2 | **553.0** | 3.4 | 0.3 | 79.8 | 0 | 1/40 | 168 | 通過 |
| 閥室 2F（`cistern`） | 2 | **218.9** | 7.9 | 1.1 | 54.8 | 0 | 7/37 | 170 | 通過 |

- 量測指令：`pnpm exec playwright test --config playwright.measure.config.ts -g '水道|閥室'`（以及前綴 `DPR=2`）。

### 回歸測試統計

| 項目 | 結果 |
| --- | --- |
| `python3 -B -m unittest discover -s tools` | **14/14 通過** |
| `pnpm run build` | **通過**（`tsc --noEmit && vite build`） |
| `pnpm run build:web` | **通過** |
| `pnpm exec node --test tools/web-loading.test.mjs` | **2/2 通過** |
| `pnpm test` | **241/241 檔案、3355/3355 測試通過**（97.20s） |
| `pnpm run test:e2e` | **513/513 通過**（1.0h） |

### 文件同步與資產盤點

- `tools/measure/walk-fps.spec.ts`：新增 `水道 1F`（`sluice`，`dock`→`cistern`）與 `閥室 2F`（`cistern`，`sluice`→`boss`）。
- `src/official/region-advice.ts`：更新 `sluice` 兩層指引（無硬編碼座標）。
- `docs/開始遊戲.txt`：更新 60 級 `逆潮水道` 段落。
- `docs/assets.md`：載明 Wave 3 沿用既有貼圖與 `cisternGrade`，**零新增 `public/` 原圖**。
- `AGENTS.md`：同步 `sluiceLayoutVersion`、`cistern`、`sluice.test.ts`／`cistern.test.ts`、`silhouetteFloors`。
- 詳見工單 `06`：`balance-boss-all.slow.test.ts -t '逆潮水道'` 擊殺／死亡通過，4 種子史詩平均 `283,875 ms` < `900,000 ms`（24 種子直測平均 `106.85 min = 1.781 h`），待使用者一併拍板。
