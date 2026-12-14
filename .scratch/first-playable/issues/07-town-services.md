# 07: 城鎮機能：商店、倉庫、NPC

**What to build:** 城鎮是怪物不會進入的安全區，回復較快。玩家點商人可購買藥水與回城卷軸、把道具賣成金幣；點倉庫管理員可存入與取出道具，倉庫內的道具不計負重；點守衛會得到往地城方向的指引。

**Blocked by:** 05（掉寶、背包、裝備）

**Status:** resolved

- [x] 商店價目以資料定義；金幣不足時購買被拒（Vitest）
- [x] 賣出道具得到金幣、道具移出背包（Vitest）
- [x] 倉庫存取後負重相應變化（Vitest）
- [x] 怪物無法進入城鎮範圍
- [x] 交易時發出存檔時機事件；存檔擴充：倉庫內容
- [x] 商店與倉庫視窗、NPC 對話框
- [x] Playwright：在商人處買一瓶藥水

參考：`.scratch/first-playable/spec.md`、`GLOSSARY.md`、`docs/adr/`。
