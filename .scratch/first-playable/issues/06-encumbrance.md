# 06: 負重

**What to build:** 背包有負重上限，由力量決定。負重超過一半時停止自然回復，達到上限時無法再撿東西並看到提示；背包與面板上看得到目前負重。

**Blocked by:** 05（掉寶、背包、裝備）

**Status:** ready-for-agent

- [ ] 負重比例 > 50% 時自然回復停止（Vitest）
- [ ] 負重達 100% 時撿取被拒並發出事件（Vitest）
- [ ] 力量提升使負重上限提高
- [ ] 介面顯示負重比例與狀態

參考：`.scratch/first-playable/spec.md`、`GLOSSARY.md`、`docs/adr/`。
