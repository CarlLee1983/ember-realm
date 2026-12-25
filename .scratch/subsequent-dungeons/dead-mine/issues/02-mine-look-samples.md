# 02: 外觀樣張：1F 礦洞、2F 礦軌交界與 3F 熔核拱門

**What to build:** 產出熄火礦坑三層的關鍵視覺樣張（暖棕土岩礦洞、石砌礦軌與冷藍洞窟交界門框、熔核玄武岩石磚與青銅爐線、嵌牆樓口配色），由使用者看過確認後才進行正式烘焙。

**Blocked by:** 無（Wave 1 確認後可立即開始）

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 準備 1F 暖棕土岩礦洞與地面色調對照樣張
- [x] 準備 2F 石砌礦軌與冷藍晶脈洞窟的交界門框樣張
- [x] 準備 3F 玄武岩石磚、青銅爐線與監工鍛廳石拱門樣張
- [x] 若生成新貼圖，一律走 `imagegen` 並記錄來源
- [x] 使用者確認三層色調、對比與地城四層有明顯區隔

## Answer

2026-12-25 使用者確認通過（「可以」）：三層色票定案（見下方提案色票表），工單 08 大型物件沿用既有原圖經 `gradedTexture` 調色，不另繪新物件原圖。本票 `look-samples/*.png` 大檔保留於本機工作目錄供參考，不進 git。

## Comments

**2026-12-25 樣張與色票對照已完成，待使用者確認**

### 生圖來源紀錄
- 已先以專案 `python3 /Users/carl/Dev/Carl/imagegen/imagegen.py`（`gpt-image-2.6-sunburst`）呼叫三次，皆明確回傳：
  `Provider HTTP 錯誤 429: You have no credits remaining. Add credits to continue using the API at https://platform.openai.com/settings/organization/billing/.`
- 依專案 `AGENTS.md`「額度明確用完才改用 AI agent 內建生圖」規則，改用內建 `image-generator` 產出三張情境樣張，並以 ImageMagick 轉為 PNG 存於 `.scratch/subsequent-dungeons/dead-mine/look-samples/`（未放入 `public/`）；色票對照板則直接讀取引擎實物貼圖（`art-source/dungeon-cave/{rock,ground}.png` 與 `public/detail/props/dungeon-masonry.png`）合成。

### 檔案與校驗清單

| 檔案 | 用途 | SHA-256 |
| --- | --- | --- |
| `.scratch/subsequent-dungeons/dead-mine/look-samples/sample-1f-mine.png` | 1F 熄火礦坑：暖棕土岩洞窟、寬 6 踩實土路、木礦車與琥珀晶簇、2×3 嵌牆下樓口 | `05dc897edb9ef5252b759a5dd387c5102b6fc0f26378c70e5eeb457f0b57e338` |
| `.scratch/subsequent-dungeons/dead-mine/look-samples/sample-2f-shaft.png` | 2F 深井礦軌：冷藍灰石砌礦軌 → 石砌交界門框 → 冷藍晶脈天然洞窟 | `0c23d8872c1efbb7d78b87a8eaee09daa24be392aa7329fe5b7461e9e167bbc1` |
| `.scratch/subsequent-dungeons/dead-mine/look-samples/sample-3f-core.png` | 3F 熔核監工層：深玄武岩石磚＋青銅爐線、雙火把首領石拱門、14×14 鍛廳、牆後剪影與嵌牆樓口 | `b19741889a7bf00d3b2b7a8168a54d9adff95d51a952942fcd6004a604f4a422` |
| `.scratch/subsequent-dungeons/dead-mine/look-samples/palette-compare.png` | 地城 4 層（既有）vs 熄火礦坑 3 層（提案）實物貼圖色票對照板 | `0d1cc3b9fa04437a21e24b99a4c07efded1f4c0899ee679a6183a9e3cef14cc8` |

### 提案色票（供工單 08／09 烘焙套用）

| 樓層 | 岩壁乘色 `rock` | 地面乘色 `ground` | 光暈 `glow` | 樓口／拱門染色 `tint` | 石磚釉 `wallGlaze`／飾邊 |
| --- | --- | --- | --- | --- | --- |
| 1F `mine`（全洞窟） | `[1.20, 0.92, 0.58]` | `[1.90, 1.48, 0.92]` | `[255, 190, 72]`（`#ffbe48`） | `0xe2b472` | — |
| 2F `shaft`（石磚＋冷藍洞混用） | `[0.76, 0.90, 1.08]` | `[1.26, 1.48, 1.72]` | `[110, 198, 255]`（`#6ec6ff`） | `0x8eb4ce` | 沿用 `rgba(20,34,50,.44)` / `#789cb8` |
| 3F `core`（全玄武岩石磚＋剪影） | — | — | `[255, 139, 66]`（`#ff8b42`） | `~0xc98862` | 沿用 `rgba(48,22,18,.48)` / `#d4824a` |

### 待使用者確認
1. 三層色調、亮度對比與地城四層（`dungeon` / `foundry` / `crypt` / `vault`）的區隔是否滿意？（特別留意 `1F mine` 與 `1F dungeon` 的暖黃赭區隔，若想再拉開可進一步提高 `mine` 琥珀色飽和度或調暗岩頂）。
2. 工單 08 大型物件是否沿用既有 `minecart`、`ore`、`lamp`、`forge-dead` 經 `gradedTexture` 調色，還是額外需要為礦坑新繪晶簇／礦軌枕木等獨立物件原圖？
