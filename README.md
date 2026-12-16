# Ember Realm

Ember Realm 是原創單機網頁斜角像素 RPG。從守爐衛、獵燼者、焰語者、煙行者、刃舞者和執燈者選擇職業，分配屬性，沿三個據點探索八個練功區。現有任務與怪物涵蓋 1 到 50 級，角色等級上限為 99 級。

打怪可取得裝備與技能書，也能挑戰首領、強化裝備、雇用傭兵或使用變身卷軸。經驗、金幣與掉寶預設倍率分別為 10、10、3，可在選項調整。進度自動保存在瀏覽器，可匯出或匯入存檔。

**舊存檔提醒**  目前使用第 8 版存檔。第 1 到 7 版無法接續，需重新建角。瀏覽器讀到舊存檔時會保留原文，可從選項匯出。若已有另一份舊檔，建角前會請你確認是否取代。

用左鍵移動、攻擊、撿取與交談。數字鍵 1–8 使用目前頁的快捷欄，按 `Tab` 換頁。`I` 開背包、`C` 開角色、`K` 開技能、`J` 開任務紀錄、`O` 開選項、`M` 切換靜音。

技術：Phaser 4、TypeScript、Vite；單元測試用 Vitest、瀏覽器測試用 Playwright。

## 本機啟動

```sh
npm ci                            # Node.js 22.12 以上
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
npm test                     # 核心、畫面與每職業每區 3 個種子的平衡測試
npm run test:e2e             # Playwright 會在 46201 埠啟動測試伺服器
npm run test:balance-chain   # 六個職業從 1 級走完八區，另驗經濟與強化
npm run test:balance-full    # 每格 10 個種子，另驗變身與傭兵的練等加速
npm run test:slow            # 包含整程、完整組與八區首領史詩測試
```

## 文件

- 用語表：`GLOSSARY.md`
- 架構決策：`docs/adr/`
- 規格與 ticket：`.scratch/`
