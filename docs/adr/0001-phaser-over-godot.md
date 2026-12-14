---
status: accepted
---

# 用 Phaser 4，不用 Godot

Ember Realm 是斜角點擊移動的打怪 RPG。就遊戲類型而言，Godot 4.7 更合身：斜角 TileMapLayer、Y-sort 遮擋排序、NavigationServer 尋路與視覺化關卡編輯器都是內建的。我們仍選 Phaser 4（TypeScript），因為這個專案主要由 agent 開發、由人試玩回饋：純文字程式碼加上 Vitest 與 Playwright，讓 agent 能自己完成「修改 → 測試 → 開瀏覽器截圖驗證」的整個迴圈，不必經過編輯器；本 repo 的其他遊戲（fox-dash、town-builder、project-aether）也用 Phaser，可以沿用經驗。

## Consequences

Godot 內建、Phaser 沒有的東西要自己補：斜角座標換算、深度排序要自己寫，尋路要另外引入函式庫，地圖則以資料檔或外部編輯器（例如 Tiled）製作。

**Falsified if:** 開發主力轉成人在視覺化工具裡擺地圖、調怪物配置，或者決定只出原生桌面版；又或者 `package.json` 裡為了補斜角、尋路、深度排序而引入的套件與自寫模組，維護成本已經超過遊戲邏輯本身。
