# 08: 快捷欄、劍士技能、藥水、回城

**What to build:** 玩家可把技能、藥水、回城卷軸放到快捷欄，用數字鍵觸發。劍士有 2 到 3 個主動技能（例如重擊、短時間提升攻擊的增益），消耗 MP 並有冷卻；藥水回復 HP/MP；回城卷軸把角色立刻傳回城鎮。

**Blocked by:** 05（掉寶、背包、裝備）

**Status:** ready-for-agent

- [ ] 核心支援設定快捷欄與使用第 N 格指令
- [ ] 技能 MP 不足或冷卻中時拒絕；增益到時結束（Vitest）
- [ ] 藥水使用後數量減少、HP/MP 回復且不超過上限（Vitest）
- [ ] 回城後角色位於城鎮並發出存檔時機事件（Vitest）
- [ ] 快捷欄顯示冷卻與數量；存檔擴充：快捷欄設定
- [ ] Playwright：按數字鍵使用回城卷軸，角色回到城鎮

參考：`.scratch/first-playable/spec.md`、`GLOSSARY.md`、`docs/adr/`。
