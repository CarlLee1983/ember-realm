# 02: 外觀樣張：逆潮水道 1F 水閘與 2F 深閘閥室色票對照

**What to build:** 產出 1F `sluice`（海岸水域＋銅邊支渠＋石砌水閘屋嵌牆下樓口）與 2F `cistern`（深海青石磚＋濕潤青銅暗水溝＋暗橘閥爐微光）的實物貼圖色票對照板與兩張情境樣張，由使用者審閱確認後再由工單 07 套用。

**Blocked by:** 無（Wave 3 規劃確認後可立即開始）

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 製作實物貼圖色票對照板 `palette-compare.png`（既有石磚 8 層 vs 2F `cistern` 提案色票，讀取既有 `dungeon-masonry.png`／`dungeon-cap.png`／`stone-1.png`／`pillar.png`／`watch-fire.png` 合成）
- [ ] 產出兩張情境樣張至 `.scratch/subsequent-dungeons/sluice/look-samples/`（不入 git、不入 `public/`）：`sample-1f-sluice.png`、`sample-2f-cistern.png`（因 `imagegen.py` 額度耗盡且內建 `image-generator` 回報 `HTTP 503`，使用者確認直接以實物貼圖色票對照板拍板）
- [x] 嚴格遵守 repo 生圖規則：先試 `python3 /Users/carl/Dev/Carl/imagegen/imagegen.py`，僅在明確顯示無額度時才改用內建生圖，並記錄來源與 SHA-256
- [x] 寫明 `cistern` 提案色票參數（`floorPalettes`、`wallGlaze`、`cisternGrade`、`regionalTint`、`masonry` shade、`ambient` ember）並送使用者審閱確認

## Notes

- 留意 2F `cistern`（深海青石磚＋濕潤青銅＋暗橘閥爐）與既有 `crypt`（青灰翠綠）、`shaft`（冷藍灰）、`sanctum`（暗青灰幽藍）與 `core`（暖炭銅）的區隔。
- `look-samples/*.png` 大檔保留於本機工作目錄，不可加入 `public/` 或 commit。

## Answer

2026-12-25 使用者確認通過（「同意」）：以實物貼圖色票對照板 `palette-compare.png` 與提案參數定案 `cistern` 色票（深海青石磚＋濕潤青銅鑲線＋暗橘閥爐微光），交由工單 07 套用，全案不新增 `public/` 原圖。

## Comments

**2026-12-25 色票對照板與參數已完成；兩張情境樣張遇容量錯誤未產出**

### 生圖來源紀錄
- 已先以專案 `python3 /Users/carl/Dev/Carl/imagegen/imagegen.py`（`gpt-image-2.6-sunburst`）呼叫 `sample-1f-sluice.png`，明確回傳：
  `Provider HTTP 錯誤 429: You have no credits remaining. Add credits to continue using the API at https://platform.openai.com/settings/organization/billing/.`
- 依專案 `AGENTS.md` 規則改派內建 `image-generator` 並行產出 `sample-1f-sluice.png` 與 `sample-2f-cistern.png`，兩者皆回傳：
  `HTTP 503 UNAVAILABLE: No capacity available for model gemini-nano-banana-3 on the server`（依指示未重試）。
- 色票對照板 `palette-compare.png` 已直接讀取實物貼圖（`dungeon-masonry.png`、`dungeon-cap.png`、`stone-1.png`、`pillar.png`、`watch-fire.png`）合成完成。

### 檔案與校驗清單

| 檔案 | 用途 | 狀態／SHA-256 |
| --- | --- | --- |
| `.scratch/subsequent-dungeons/sluice/look-samples/palette-compare.png` | 既有石磚 8 層 vs 2F `cistern` 提案色票實物貼圖對照板（1468×952） | `b14069481539fe24b163d114f05cda67be649c1c42f731b4d9164dccbbaba93f` |
| `.scratch/subsequent-dungeons/sluice/look-samples/sample-1f-sluice.png` | 1F 水閘與石砌水閘屋嵌牆下樓口情境樣張 | 未產出（`imagegen` 額度耗盡、內建 `image-generator` 503） |
| `.scratch/subsequent-dungeons/sluice/look-samples/sample-2f-cistern.png` | 2F 深閘閥室與首領石拱門閥廳情境樣張 | 未產出（`imagegen` 額度耗盡、內建 `image-generator` 503） |

### 2F `cistern` 提案色票參數（供工單 07 套用）

| 欄位 | 提案值 |
| --- | --- |
| `floorPalettes.cistern` | `{ wash: '#0a18207a', road: '#16283498', curb: '#060e14', inlay: '#c2925880', warm: '#f08c387a', cool: '#4eb8c858' }` |
| `wallGlaze.cistern` | `{ left: 'rgba(18,40,52,.46)', right: 'rgba(8,18,26,.70)', trim: '#b88c52', moss: 'rgba(24,62,64,.36)' }` |
| `cisternGrade` | `{ name: 'cistern', saturation: 0.56, multiply: ['#7294a6', 0.92], lit: { 'props/lamp': [[.4, .29, .1, .1], [.595, .443, .1, .1], [.4, .578, .1, .1]], 'props/watch-fire': [[.497, .25, .21, .235]] } }` |
| `regionalTint.cistern` | `'#071e2c32'` |
| `masonry` shade | `'#142c3899'` |
| `ambient` ember | `0x68d4de` |

- 全案不新增任何 `public/` 美術原圖。

### 待使用者確認
1. 審閱 `palette-compare.png` 後，是否滿意 2F `cistern` 相較既有 8 層石磚（尤其 `crypt`、`shaft`、`sanctum`、`core`）的色相與明暗區隔？
2. 是否接受直接以實物貼圖色票對照板拍板並進入工單 03–08 實作，或要稍後補試產出兩張情境樣張？
