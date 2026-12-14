# Ember Realm

原創的單機網頁斜角像素 RPG：建立劍士、打怪練等、掉寶、回城補給，進度存在瀏覽器裡。核心循環是「打怪、練等、掉寶」，經驗、金幣、掉寶倍率可隨時調整。

目前進度：第一個可玩版本的專案骨架——在斜角城鎮裡左鍵點地面，角色自動繞過障礙走過去，鏡頭跟隨，畫面底部有固定面板的空殼。

技術：Phaser 4、TypeScript、Vite；單元測試用 Vitest、瀏覽器測試用 Playwright。

## 本機啟動

```sh
npm install
npx playwright install chromium   # 第一次跑 E2E 前
npm run dev                        # http://127.0.0.1:5173
```

## 建置

```sh
npm run build     # 先 tsc --noEmit 型別檢查，再 vite build，輸出到 dist/
npm run preview   # 預覽建置結果
```

## 測試

```sh
npm test            # Vitest：遊戲核心（src/core/）
npm run test:e2e    # Playwright：瀏覽器冒煙（e2e/），會自動啟動 dev server
```

## 文件

- 用語表：`GLOSSARY.md`
- 架構決策：`docs/adr/`
- 規格與 ticket：`.scratch/`
