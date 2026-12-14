# 01: 專案骨架：在城鎮裡走動

**What to build:** 玩家打開網頁就看到一張斜角的城鎮地圖（色塊佔位），左鍵點地面，角色自動繞過障礙物走過去，被建築正確遮擋，鏡頭跟著角色；畫面底部有固定面板的空殼。這張同時建立專案本身與核心入口的最小形態，後續所有 ticket 都在它上面長。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] `games/ember-realm/` 為獨立 git repo，附 README.md（啟動、建置、測試指令）與 AGENTS.md（遊戲專屬規則、指令、指向 GLOSSARY 與 ADR）
- [ ] Vite + Phaser 4 + TypeScript 可 `npm run dev` 啟動、`npm run build` 通過型別檢查；依賴版本先查證官方文件再固定
- [ ] Vitest 與 Playwright 均可執行，`npm test` 跑單元測試、另有指令跑 E2E
- [ ] 核心入口（不 import Phaser，ADR 0002）可建立一局遊戲、下達「移動到某格」指令、以固定步長推進時間、讀取角色位置；以 Vitest 驗證角色會沿可通行路徑抵達目的地、點不可達格時走到最近可達點
- [ ] 尋路使用現成格子尋路函式庫（先查證 API），不自寫
- [ ] 內部解析度 960×540、整數倍放大；64×32 菱形地塊；物件依深度排序
- [ ] 底部固定面板佔位（HP/MP、經驗、快捷欄、訊息欄的區塊）
- [ ] Playwright 冒煙：載入頁面、點地面、角色位置改變

參考：`.scratch/first-playable/spec.md`、`GLOSSARY.md`、`docs/adr/`。
