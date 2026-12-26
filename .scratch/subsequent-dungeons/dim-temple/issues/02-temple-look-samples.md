# 02: 外觀樣張：三層全石磚聖殿色票與情境對照

**What to build:** 產出熄燈聖殿三層（1F 暮紫灰金＋冷燭、2F 暗青灰石板＋幽藍燭光、3F 黑曜金箔＋暗紅餘燼）的實物貼圖色票對照板與三張情境樣張，由使用者審閱確認色溫、對比與世代區隔後再由工單 08 套用。

**Blocked by:** 無（Wave 2 規劃確認後可立即開始）

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 製作實物貼圖色票對照板 `palette-compare.png`（地城 4 層＋礦坑 3 層 vs 聖殿 3 層提案色票，讀取既有 `dungeon-masonry.png`／`dungeon-cap.png` 與調色參數合成）
- [x] 產出三張情境樣張至 `.scratch/subsequent-dungeons/dim-temple/look-samples/`（不入 git）：`sample-1f-temple.png`、`sample-2f-sanctum.png`、`sample-3f-altar.png`
- [x] 嚴格遵守 repo 生圖規則：先試 `python3 /Users/carl/Dev/Carl/imagegen/imagegen.py`，僅在明確顯示無額度時才改用內建生圖，並在本票 `## Answer

2026-12-25 使用者確認通過（「滿意」）：三層色票定案，工單 08 沿用既有石磚與大型物件原圖經 `gradedTexture` 調色，不新增 `public/` 原圖。本票 `look-samples/*.png` 大檔保留於本機工作目錄供參考，不進 git。

## Comments` 記錄來源與 SHA-256
- [x] 確認三層皆沿用既有大型物件原圖經 `gradedTexture` 調色，**不新增 `public/` 美術原圖**
- [x] 寫明三層提案參數（`floorPalettes`、`wallGlaze`、`gradedTexture` 的 `saturation`／`multiply`／`lit`、樓口與石拱門 `tint`）並獲使用者確認

## Notes

- `look-samples/*.png` 大檔保留於本機工作目錄供審閱，不可提交進 git，也不放入 `public/`。
- 留意 1F `temple`（暮紫灰金）與既有 4F `vault`（偏紫金箔）的色相與明度區隔，以及 3F `altar`（黑曜金箔＋暗紅餘燼）與礦坑 3F `core`（暖炭銅色）的對比。

## Answer

2026-12-25 使用者確認通過（「滿意」）：三層色票定案，工單 08 沿用既有石磚與大型物件原圖經 `gradedTexture` 調色，不新增 `public/` 原圖。本票 `look-samples/*.png` 大檔保留於本機工作目錄供參考，不進 git。

## Comments

**2026-12-25 樣張與色票對照已完成，待使用者確認**

### 生圖來源紀錄
- 已先以專案 `python3 /Users/carl/Dev/Carl/imagegen/imagegen.py`（`gpt-image-2.6-sunburst`）呼叫 `sample-1f-temple.png`，明確回傳：
  `Provider HTTP 錯誤 429: You have no credits remaining. Add credits to continue using the API at https://platform.openai.com/settings/organization/billing/.`
- 依專案 `AGENTS.md`「額度明確用完才改用 AI agent 內建生圖」規則，改用內建 `image-generator` 並行產出三張情境樣張，並以 ImageMagick 轉為 PNG 存於 `.scratch/subsequent-dungeons/dim-temple/look-samples/`（未放入 `public/`）；色票對照板則直接讀取實物貼圖（`public/detail/props/dungeon-masonry.png`、`public/detail/props/dungeon-cap.png`、`public/detail/terrain/stone-1.png`）合成。

### 檔案與校驗清單

| 檔案 | 用途 | SHA-256 |
| --- | --- | --- |
| `.scratch/subsequent-dungeons/dim-temple/look-samples/palette-compare.png` | 既有石磚 5 層 vs 聖殿提案 3 層實物貼圖色票對照板 | `ebcf28f9e0260dd866f29904e335adbac5cd34aa2d950d922476e3d3f1d02845` |
| `.scratch/subsequent-dungeons/dim-temple/look-samples/sample-1f-temple.png` | 1F 外殿情境：暮紫灰金石柱廊、寬主道金邊鑲線、壁龕冷燭（註：右上樓梯龕門洞未挖開，僅作色調／氛圍參考，實機仍用 `stairwell.ts` 嵌牆樓口） | `d282db77a6b86bd7e8bdd0f1a7502493c6b94fa726fd13dcb5a152595429a6d1` |
| `.scratch/subsequent-dungeons/dim-temple/look-samples/sample-2f-sanctum.png` | 2F 暗燭迴廊情境：暗青灰炭石板、對稱拱廊偏堂、幽藍燭光與濕潤石面 | `f123fdc62376c3bf32055114abfb941d6b66d92384d4f6c81c542a4ec78df936` |
| `.scratch/subsequent-dungeons/dim-temple/look-samples/sample-3f-altar.png` | 3F 殘燼聖壇情境：黑曜石磚配金箔飾線、雙火盆首領石拱門、14×14 寬敞淨空聖壇與暗紅餘燼 | `ec4ba431041498c22ff6cb03e534ffeceb20a8d31a187fb0f5c190e572235517` |

> 註：`sample-1f-temple.png` 的第二次修圖（挖開右上樓梯門洞與補齊右下緣）遇到 `HTTP 503: No capacity available for model gemini-nano-banana-3`，未重試；色調與柱廊主道氛圍清楚，可直接供色票定案參考。

### 提案色票參數（供工單 08 套用）

| 樓層 | 定位 | `floorPalettes`（`wash` / `road` / `inlay` / `warm` / `cool`） | `wallGlaze`（`left` / `right` / `trim` / `moss`） | `gradedTexture`（`saturation` / `multiply`） | 樓口／拱門 `glazeTint` 預估 |
| --- | --- | --- | --- | --- | --- |
| 1F `temple` | 暮紫灰金＋冷燭 | `#16131c74` / `#2b253096` / `#b5a27a7a` / `#e8d29c78` / `#9a8eb844` | `rgba(46,38,52,.42)` / `rgba(18,15,24,.66)` / `#c2ae82` / `rgba(44,38,48,.24)` | `0.52` / `['#aba0b8', 0.90]` | `~0xbcafb8` |
| 2F `sanctum` | 暗青灰石板＋幽藍燭光 | `#0c111c7a` / `#1a223298` / `#6e84a870` / `#9ec4e86c` / `#5e88d852` | `rgba(22,30,48,.48)` / `rgba(10,13,24,.70)` / `#7e94b8` / `rgba(24,34,52,.30)` | `0.58` / `['#7c8ca8', 0.92]` | `~0x939eb4` |
| 3F `altar` | 黑曜金箔＋暗紅餘燼 | `#120c1082` / `#22161c9e` / `#d4a64e8c` / `#e84c387e` / `#9c2c3856` | `rgba(34,20,24,.54)` / `rgba(12,7,10,.76)` / `#d6aa54` / `rgba(48,16,20,.28)` | `0.55` / `['#9e7678', 0.90]` | `~0xa0888d` |

- `lit` 自發光保留橢圓沿用既有 `cryptGrade`／`shaftGrade` 座標（`props/lamp`、`props/watch-fire`）。
- 三層皆不新增 `public/` 美術原圖。

### 待使用者確認
1. 三層色調、明暗對比與既有地城／礦坑樓層（尤其是 1F `temple` vs 4F `vault`、2F `sanctum` vs 2F `shaft`、3F `altar` vs 3F `core`）的區隔是否滿意？
2. 是否同意照上述色票參數交由工單 08 套用，並沿用既有大型物件經 `gradedTexture` 調色？
