---
status: accepted
---

# 遊戲邏輯與 Phaser 渲染分層

戰鬥公式、經驗曲線、掉寶抽選、負重、死亡懲罰、倍率、存檔序列化這些遊戲規則，寫成不 import Phaser 的純 TypeScript 模組，放在 `src/core/`；Phaser 場景只負責輸入、畫面與音效，透過呼叫 core 的函式和讀取 core 的狀態來運作。這麼做是為了讓規則可以用 Vitest 直接做 TDD（不必啟動遊戲迴圈），平衡調整能用測試驗證，也讓 ADR 0001 的引擎選擇日後真的有機會反悔。代價是多一層狀態轉接：場景不能直接改遊戲數值，必須經過 core。

**Falsified if:** `src/core/` 裡出現 `phaser` 的 import，或者大部分遊戲規則改成寫在場景裡、core 只剩薄薄一層，分層已經名存實亡。
