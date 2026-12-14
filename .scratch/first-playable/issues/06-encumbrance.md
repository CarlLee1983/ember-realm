# 06: 負重

**What to build:** 背包有負重上限，由力量決定。負重超過一半時停止自然回復，達到上限時無法再撿東西並看到提示；背包與面板上看得到目前負重。

**Blocked by:** 05（掉寶、背包、裝備）

**Status:** resolved

- [x] 負重比例 > 50% 時自然回復停止（Vitest）
- [x] 負重達 100% 時撿取被拒並發出事件（Vitest）
- [x] 力量提升使負重上限提高
- [x] 介面顯示負重比例與狀態

參考：`.scratch/first-playable/spec.md`、`GLOSSARY.md`、`docs/adr/`。

## 實作備註

- 負重上限 = 20 + 力量 × 5（`statCoefficients.carryBase／carryPerStr`），是衍生數值 `carryCapacity`；超過 50%（`encumbranceRules.heavyAbove`）為 heavy，達 100% 為 full。
- 撿起後總重會超過上限就整筆被拒（不拆堆）；剛好等於上限允許。事件：`pickup-refused`（reason `overweight`）、`encumbrance-changed`（load）。
- 不改存檔結構：負重完全由背包、裝備與屬性推導，沒有要保存的狀態；讀檔當下的負重狀態不發事件。
- 測試：`src/core/encumbrance.test.ts`、`e2e/encumbrance.spec.ts`。
