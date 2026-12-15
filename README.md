# Ember Realm

原創的單機網頁斜角像素 RPG：建立守爐衛、打怪練等、掉寶、回城補給，進度存在瀏覽器裡。核心循環是「打怪、練等、掉寶」，經驗、金幣、掉寶倍率可隨時調整。

目前進度：第一個可玩版本（規格 `.scratch/first-playable/spec.md`，14 張 ticket 全數完成）。可建立守爐衛、在城鎮／野外／地城打 6 種怪物練到 15 級、掉寶與裝備、負重、商店與倉庫、快捷欄技能與回城、死亡懲罰與休閒模式、可調倍率、音效與 CC0 美術，進度自動存在瀏覽器並可匯出匯入。

操作：左鍵移動／攻擊／撿取／與 NPC 對話；數字鍵 1–8 快捷欄；`I` 背包、`C` 角色、`K` 技能、`O` 選項、`M` 靜音。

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
