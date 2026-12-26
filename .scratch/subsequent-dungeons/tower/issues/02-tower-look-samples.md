# 02: 外觀樣張：回燈塔 2F–6F 逐層高度色票對照

**What to build:** 產出回燈塔 2F–6F（`tower-2f`～`tower-6f`）室內石磚牆＋光井的逐層高度遞進色票對照板（`palette-compare.png`，與既有 10 層石磚地城／礦坑／聖殿／閥室對照），確認與既有樓層的色相與明暗區隔，送使用者拍板後由工單 08 套用。

**Blocked by:** 無（Wave 4 規格核准後可立即開始）

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 直接讀取既有貼圖（`dungeon-masonry.png`、`dungeon-cap.png`、`stone-1.png`、`pillar.png`、`watch-fire.png`）製作實物貼圖色票對照板 `.scratch/subsequent-dungeons/tower/look-samples/palette-compare.png`（不入 git、不入 `public/`）
- [x] 若要嘗試產出情境樣張，嚴格遵守根目錄 `AGENTS.md` 生圖規則：本票直接以實物貼圖色票對照板呈審（比照 Wave 3 `palette-compare.png` 拍板流程，全案零新增 `public/` 原圖），並記錄檔案與 SHA-256
- [x] 列出 `tower-2f`～`tower-6f` 五層遞進色票參數（`floorPalettes`、`wallGlaze`、`floorGrade`、`regionalTint`、`masonry` shade、`ambient` ember），並留意從 1F 海霧露天 → 2F 鏡廊銀青 → 3F 風廊風蝕灰岩青銀 → 4F 逆光灰金 → 5F 侍衛暗鐵鋼灰 → 6F 無焰星藍銀黑 → 7F 破曉海霧頂台的層次過渡
- [x] 送使用者審閱確認，全案不新增任何 `public/` 原圖

## Answer

2026-12-26 使用者確認通過（「同意」）：以實物貼圖色票對照板 `palette-compare.png`（SHA-256 `1040b2e18e82c611cfef4dbcf5bca06da549f734dc87d83d4b69635e20ec5832`）與提案參數定案 `tower-2f`～`tower-6f` 逐層遞進色票（`tower-3f` 採用修正後的風蝕灰岩＋海風青銀色票），交由工單 08 套用，全案零新增 `public/` 原圖。

## Notes

- 注意與既有 10 層石磚（`dungeon`、`crypt`、`vault`、`mine`、`shaft`、`core`、`temple`、`sanctum`、`altar`、`cistern`）維持清晰辨識度。
- `look-samples/` 保留於本機工作目錄，絕不可加入 `public/` 或 commit。

## Comments

**2026-12-26 色票對照板已完成（等待使用者視覺拍板）**

- 初版視覺檢查發現兩個問題並已修正：
  1. `stone-1.png` 本身為 `256×128` 等角菱形透明圖，移除多餘的 45° 旋轉後改直接等比例繪製菱形地面與石道。
  2. 原提案 `tower-3f`（`#7e92ae`）與 `sanctum`（`#7c8ca8`）過度相近；已改為較明亮通透的**風蝕灰岩＋海風青銀**（`#9caaa4`、`trim #bccac2`），與 `sanctum`、`crypt` 及 `tower-2f` 皆具清楚區隔。

### 檔案與校驗

| 檔案 | 用途 | 尺寸／SHA-256 |
| --- | --- | --- |
| `.scratch/subsequent-dungeons/tower/look-samples/palette-compare.png` | 既有 10 層石磚 vs 提案 `tower-2f`～`tower-6f` 實物貼圖對照板 | `1692×882` / `1040b2e18e82c611cfef4dbcf5bca06da549f734dc87d83d4b69635e20ec5832` |

### `tower-2f`～`tower-6f` 提案色票參數（供工單 08 套用）

#### `tower-2f`（折射鏡廊 — 海霧銀青石磚＋鏡面冷青光）
- `floorPalettes`: `{ wash: '#0c181e72', road: '#1b2e3894', curb: '#081116', inlay: '#9cb8c67c', warm: '#f0c87872', cool: '#78d8e858' }`
- `wallGlaze`: `{ left: 'rgba(34,54,66,.40)', right: 'rgba(14,24,32,.64)', trim: '#adc4d0', moss: 'rgba(46,74,82,.26)' }`
- `floorGrade`: `{ name: 'tower-2f', saturation: 0.56, multiply: ['#8aa8b6', 0.90], lit: lamp + watch-fire }`
- `regionalTint`: `'#0c222e2c'`｜`masonry` shade: `'#1c323e94'`｜`ambient` ember: `0x8ce0f0`

#### `tower-3f`（雙環風廊 — 風蝕灰岩＋海風青銀）
- `floorPalettes`: `{ wash: '#141a186a', road: '#26302c8c', curb: '#0c100f', inlay: '#b6c6bc7a', warm: '#eed09072', cool: '#78d4b854' }`
- `wallGlaze`: `{ left: 'rgba(54,66,64,.36)', right: 'rgba(22,28,28,.60)', trim: '#bccac2', moss: 'rgba(52,78,68,.26)' }`
- `floorGrade`: `{ name: 'tower-3f', saturation: 0.62, multiply: ['#9caaa4', 0.88], lit: lamp + watch-fire }`
- `regionalTint`: `'#12201c28'`｜`masonry` shade: `'#26323090'`｜`ambient` ember: `0x8ee2c8`

#### `tower-4f`（逆光石階 — 暮影灰金石磚＋斜陽逆光琥珀）
- `floorPalettes`: `{ wash: '#18141076', road: '#2c251c96', curb: '#100d0a', inlay: '#d4ae6a82', warm: '#f8b45484', cool: '#6c88ae4c' }`
- `wallGlaze`: `{ left: 'rgba(54,44,34,.42)', right: 'rgba(22,18,16,.68)', trim: '#d6b472', moss: 'rgba(52,44,34,.24)' }`
- `floorGrade`: `{ name: 'tower-4f', saturation: 0.50, multiply: ['#a89a84', 0.90], lit: lamp + watch-fire }`
- `regionalTint`: `'#1e160c2e'`｜`masonry` shade: `'#2c241b96'`｜`ambient` ember: `0xf2be68`

#### `tower-5f`（侍衛窄橋 — 暗鐵鋼灰石磚＋冷銅衛燈）
- `floorPalettes`: `{ wash: '#1213167c', road: '#22252a9a', curb: '#0a0b0e', inlay: '#a89a7e7e', warm: '#e89e4e7c', cool: '#7c94ae50' }`
- `wallGlaze`: `{ left: 'rgba(36,40,46,.48)', right: 'rgba(14,16,20,.74)', trim: '#a89a7e', moss: 'rgba(38,44,48,.26)' }`
- `floorGrade`: `{ name: 'tower-5f', saturation: 0.64, multiply: ['#80868e', 0.92], lit: lamp + watch-fire }`
- `regionalTint`: `'#10131834'`｜`masonry` shade: `'#20242a9a'`｜`ambient` ember: `0xd8a868`

#### `tower-6f`（無焰鏡廳 — 深星藍銀黑石＋冷月無焰光束）
- `floorPalettes`: `{ wash: '#0c0e1c82', road: '#1a1e349e', curb: '#060710', inlay: '#c2cce488', warm: '#e6c27874', cool: '#9ec4ff62' }`
- `wallGlaze`: `{ left: 'rgba(26,32,58,.50)', right: 'rgba(10,12,26,.76)', trim: '#c2cce4', moss: 'rgba(32,38,68,.28)' }`
- `floorGrade`: `{ name: 'tower-6f', saturation: 0.54, multiply: ['#727ea4', 0.92], lit: lamp + watch-fire }`
- `regionalTint`: `'#0a0e2436'`｜`masonry` shade: `'#161c349c'`｜`ambient` ember: `0xb8d8ff`

- 全案不新增任何 `public/` 美術原圖。
