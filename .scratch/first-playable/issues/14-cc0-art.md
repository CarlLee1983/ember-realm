# 14: 換上 CC0 美術

**What to build:** 地塊、劍士、怪物、NPC、地上道具與介面圖示的色塊佔位，全部換成風格統一的 CC0 斜角像素素材，呈現暗色中世紀奇幻的懷舊感。

**Blocked by:** 07（城鎮機能：商店、倉庫、NPC）、09（怪物生態與世界地圖）

**Status:** resolved

- [x] 所有素材為 CC0，來源、作者、授權記錄在 repo 內的素材清單（`docs/assets.md` 的「美術」：Dungeon Crawl Stone Soup 封包，內附 CC0 的 LICENSE.txt，OpenGameArt 授權欄 CC0；檔案由 `tools/build-art.py` 產生，`src/core/art.test.ts` 確認資料表與檔案一致）
- [x] 地塊對齊 64×32 菱形格、整數倍放大不糊（地塊原生 64×32、建築方塊 64×64，Phaser 以 1 倍繪製，`pixelArt` 與整數倍 zoom 不變；`e2e/art.spec.ts` 逐場景截圖，已看過截圖對齊）
- [x] 角色與怪物有至少待機、移動、攻擊的動畫或姿勢（素材是單張靜態圖，姿勢由 `src/render/actor-sprite.ts` 用位移做出；`e2e/art.spec.ts` 的兩個姿勢測試各自觀察到 idle、move、attack）
- [x] 不臨摹任何既有商業遊戲的素材或造型（全部取自 Dungeon Crawl Stone Soup 開源圖塊，沒有仿製任何商業遊戲的圖）
- [x] Playwright 截圖確認各場景正常顯示（`e2e/art.spec.ts`：城鎮、野外、地城各斷言美術全載入、畫布非空白，截圖存 `test-results/art-*.png`，已目視檢查）

參考：`.scratch/first-playable/spec.md`、`GLOSSARY.md`、`docs/adr/`。

## 實作備註

- 素材取自 OpenGameArt 的 Dungeon Crawl 32×32 圖塊（CC0）。找過的替代方案：Kenney 的 Isometric Miniature Dungeon 是 3D 渲染風且只有一個角色；「Isometric Classic Hero + Tiles」色調太鮮豔；故選 Dungeon Crawl 的暗色寫實像素風，同一套涵蓋地塊材質、角色、怪物、道具與技能圖示。
- 地塊與建築方塊是用 `tools/build-art.py` 把 32×32 材質以最近鄰取樣貼成 64×32 菱形（一對一，沒有縮放）；角色用 `player/` 圖層疊成一張。
- 所有六種怪物都找到對應的 CC0 圖，沒有留任何色塊佔位；各自是不同的圖，主動怪腳下多一圈紅圈、名稱偏紅。
- 載入改在場景 `preload`，所以 `window.__ember` 等場景建好才出現（`launch` 的 `onReady`）；`e2e/support.ts` 的 `snapshotOf` 因此先等它，並在頁面重新載入時重試（順手消掉 save.spec 匯入測試原本的「Execution context was destroyed」抖動）。
- 快捷欄為了放 32×32 圖示，格子加寬到 34 px，面板的快捷欄區塊加寬、訊息欄區塊相應縮窄。
