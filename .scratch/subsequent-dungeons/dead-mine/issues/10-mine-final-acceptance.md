# 10: 熄火礦坑整體驗收、攻略同步與試走

**What to build:** 完成三層熄火礦坑的效能量測、官網圖鑑與攻略去座標化、文件同步與完整測試回歸，最後由使用者試走三層並認可後併回基準。

**Blocked by:** 06、07、08、09

**Status:** needs-triage

規格：[spec.md](../spec.md)

- [ ] 擴充並執行 `walk-fps.spec.ts` 量測礦坑 1F、2F、3F 的 DPR 1 與 DPR 2 幀率與畫布記憶體（門檻 ≥ 48.5 fps），結果記於 Comments
- [ ] 移除 `src/official/region-advice.ts` 中礦坑的硬編碼座標 `（25, 3）`，改寫為樓層與方位指引
- [ ] 同步更新 `docs/assets.md`、`docs/開始遊戲.txt`、`AGENTS.md` 中的存檔欄位與地圖說明
- [ ] `pnpm run build`、`pnpm run build:web`、`pnpm test`、`pnpm run test:e2e`（含官網圖鑑與查詢）通過
- [ ] 使用者試走認可：1F 主路與礦洞氛圍、2F 礦軌交界與找路、3F 噬岩巨蜈穿刺與熄火監工首領房
