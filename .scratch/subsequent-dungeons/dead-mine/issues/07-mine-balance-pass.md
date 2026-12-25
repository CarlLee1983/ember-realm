# 07: 熄火礦坑練功時間校準

**What to build:** 確認六職業從 21 級進場、在新的三層熄火礦坑練到 27 級並湊齊目標裝備的平均耗時仍落在 1 到 1.5 小時，必要時依「扣除走回獵場時間 → 調整怪群疏密 → 調整經驗掉寶」順序校準。

**Blocked by:** 03、04、05

**Status:** needs-triage

規格：[spec.md](../spec.md)

- [ ] 若需要區分「從餘燼渡走回礦坑獵場」的時間，擴充 `src/core/balance-bot-time.ts` 記錄（不改機器人行為）
- [ ] 先跑六職業 3 種子：`pnpm run test:balance -t 熄火礦坑`
- [ ] 達標後跑 10 種子：`pnpm run test:balance-full -t 熄火礦坑`
- [ ] 在本票 `## Comments` 記錄各職業平均練等時間、湊裝時間、死亡數與調整前後對照
