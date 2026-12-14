# 11: 倍率與選項選單

**What to build:** 玩家在選項選單調整經驗倍率、金幣倍率、掉寶倍率與休閒模式開關，調整立即生效並隨存檔保存。新存檔預設經驗 10 倍、金幣 5 倍、掉寶 3 倍。

**Blocked by:** 05（掉寶、背包、裝備）、10（死亡懲罰與休閒模式）

**Status:** ready-for-agent

- [ ] 倍率乘在基礎經驗、金幣上（Vitest）
- [ ] 掉寶倍率作用在機率上，封頂於必定掉落（Vitest）
- [ ] 新遊戲預設 10 / 5 / 3；調整後存出再讀入保留（Vitest）
- [ ] 選項視窗含三項倍率與休閒模式開關
- [ ] Playwright：調高經驗倍率後擊殺同一種怪得到更多經驗

參考：`.scratch/first-playable/spec.md`、`GLOSSARY.md`、`docs/adr/`。
