# 10: 死亡懲罰與休閒模式

**What to build:** 角色 HP 歸零時死亡：扣除一部分經驗值、經驗不足時降級，並有低機率讓一件身上裝備掉落在死亡地點；之後在城鎮復活，訊息顯示損失了什麼。玩家可回死亡地點撿回掉落的裝備（在它消失前）。休閒模式下只扣經驗、不降級也不掉裝備。

**Blocked by:** 05（掉寶、背包、裝備）、09（怪物生態與世界地圖）

**Status:** resolved

- [x] 固定種子下的死亡結果：扣除經驗量、是否降級、掉落哪件裝備，以字面期望值驗證（Vitest）（`src/core/death.test.ts`）
- [x] 休閒模式下死亡不降級、不掉裝備（Vitest）（`death.test.ts` 的「休閒模式」；選項視窗勾選框的 e2e 在 `e2e/save.spec.ts`）
- [x] 死亡事件攜帶損失內容；復活於城鎮（`death.test.ts`「掉在野外的裝備」、`world.test.ts`）
- [x] 掉落的裝備以地上道具形式存在於死亡地點（`death.test.ts`；存出再讀入與剩餘時間也在其中與 `save.test.ts`）
- [x] 存檔擴充：休閒模式旗標（`casualMode`；另有 `character.highestLevel`、`groundItems`，往返測試在 `death.test.ts`、`save.test.ts`）

參考：`.scratch/first-playable/spec.md`、`GLOSSARY.md`、`docs/adr/`。
