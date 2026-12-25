# 09: 熄燈聖殿整體驗收、攻略同步與試走

**What to build:** 完成三層熄燈聖殿的 DPR 1／2 走動效能量測、官網攻略更新、文件與白名單同步、完整測試回歸，最後經使用者試走三層認可後再併回 `main`。

**Blocked by:** 06、07、08

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 擴充 `tools/measure/walk-fps.spec.ts` 加入聖殿 1F `temple`、2F `sanctum`、3F `altar` 路線，量測 DPR 1 與 DPR 2 幀率與畫布記憶體（門檻 ≥ 48.5 fps），結果記於 `## Comments`
- [x] 更新 `src/official/region-advice.ts` 的 `dim-temple` 指引（三層結構、1F 主路與 `dead-wick`、2F 暗燭迴廊、3F 熄燈大祭司半徑 4「熄燈長夜」與獵物分布，不含硬編碼座標），並確認 `shoal` 敘述仍與 1F 南門一致
- [x] 同步更新 `AGENTS.md`（`templeLayoutVersion`、若新增則補 `dim-temple` 至 `returnTripDeductedZones`、測試檔案清單）、`docs/開始遊戲.txt` 與 `docs/assets.md`（確認無新增未列管素材）
- [x] 完整回歸驗證全部通過：`python3 -B -m unittest discover -s tools`、`pnpm run build`、`pnpm run build:web`、`pnpm exec node --test tools/web-loading.test.mjs`、`pnpm test`、`pnpm run test:e2e`
- [x] 使用者試走認可：1F 外殿柱廊／主路／南端水門玄關、2F 暗燭迴廊與找路、3F 殘燼聖壇與熄燈大祭司首領戰（認可前不併入 `main`、未經要求不 `git push`）

## Comments

**2026-12-25 驗收數據（待使用者試走）**

### 走動效能量測（`measure:walk -g '聖殿'`，Apple M4 Metal）

| 樓層 | DPR | FPS | `frameP95Ms` | `updateMedianMs` | `groundMB` | `rockMB` | 怪數（活躍/模擬） | 步數 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| 聖殿 1F（`temple`） | 1 | 180.5 | 12.8 | 1.2 | 109.2 | 0 | 3/51 | 294 |
| 聖殿 2F（`sanctum`） | 1 | 88.0 | 20.7 | 3.4 | 109.2 | 0 | 9/60 | 290 |
| 聖殿 3F（`altar`） | 1 | 95.1 | 17.5 | 3.4 | 66.9 | 0 | 6/46 | 200 |
| 聖殿 1F（`temple`） | 2 | 56.9 | 36.0 | 6.2 | 109.2 | 0 | 3/51 | 294 |
| 聖殿 2F（`sanctum`） | 2 | 61.7 | 35.3 | 5.7 | 109.2 | 0 | 5/60 | 290 |
| 聖殿 3F（`altar`） | 2 | 51.2 | 38.5 | 6.0 | 66.9 | 0 | 6/46 | 200 |

全數 6 組均達 ≥ 48.5 fps 門檻。註：`temple` 與 `sanctum` 為 96×96 全石磚地面烘焙（`groundMB: 109.2`），`altar` 為 72×72（`groundMB: 66.9`），未新增任何 `public/` 原圖。

### 完整回歸驗證

- `python3 -B -m unittest discover -s tools`：**14/14 通過**
- `pnpm run build`：通過（`tsc --noEmit && vite build`）
- `pnpm run build:web`：通過
- `pnpm exec node --test tools/web-loading.test.mjs`：**2/2 通過**
- `pnpm test`：**239/239 檔、3,312/3,312 項通過**（64s）
- `pnpm run test:e2e`：**506/506 項通過**（51.3m，一次過關）

### 攻略與文件同步

- `src/official/region-advice.ts`：更新 `dim-temple` 三層結構、主路／`dead-wick`、2F 暗燭迴廊、3F 熄燈大祭司半徑 4「熄燈長夜」與獵物指引（無硬編碼座標）；保留 `shoal` 敘述與 1F 南門一致。
- `AGENTS.md`：補記 `templeLayoutVersion`、`sanctum`／`altar`、`silhouetteFloors` 與 `temple.test.ts`／`sanctum.test.ts`／`altar.test.ts`（`dim-temple` 不需列入 `returnTripDeductedZones`）。
- `docs/開始遊戲.txt`：補上熄燈聖殿（41–50 級，危險區）三層說明與 1F 主路南門引導。
- `docs/assets.md`：記明熄燈聖殿三層全數複用既有素材與 `graded-texture.ts` 調色，未新增 `public/` 圖檔。
- `tools/measure/walk-fps.spec.ts`：擴充聖殿 1F、2F、3F 路線。

### 使用者試走結論

2026-12-25 使用者指示「commit 並併回 main」，Wave 2（`dim-temple`）工單 01–09 全數結案。
