# 16: 新職業與召喚物的 CC0 美術來源

Type: research
Status: resolved

## Question

新職業（重裝近戰、遠程射手、法術、刺客）、召喚物、新武器類型與狀態效果圖示，有哪些 CC0 像素素材可用？先查目前用的 Dungeon Crawl Stone Soup 圖塊涵蓋多少（`docs/assets.md`、`tools/build-art.py`），不足的部分列出其他 CC0 來源與授權確認方式。

## Answer

DCSS（現行來源，6029 張全是 32×32）涵蓋四職業角色圖層（弓、弩、法杖、匕首、盾可疊）、召喚物（spectral、骷髏、元素、小鬼）與弓、法杖、盾的道具圖示；缺的是獨立的狀態效果圖示（流血、暈眩、凍結無對應），以及單張雙刀圖示（用兩把短刀並排）。其他 CC0 來源（Kenney 系列、0x72 DungeonTileset II）都是 16×16 粗輪廓，畫風搭不上，只當備案。建議：不引進第二來源，狀態圖示先用 `gui/spells/enchantment/`、`effect/` 暫代，或自繪約十來個 32×32 圖示。未能確認：Kenney 封包未解壓驗證、OpenGameArt DCSS 補充包頁 403、暫代圖語意未目視。

完整研究：分支 `research/class-art-sources`（commit `c9d9e25`）的 `docs/research/class-art-sources.md`，不合併。
