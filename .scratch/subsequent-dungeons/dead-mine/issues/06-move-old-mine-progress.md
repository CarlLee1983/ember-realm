# 06: 礦坑舊進度搬移至同層入口

**What to build:** 載入缺 `mineLayoutVersion` 的舊存檔（含多角色名冊與舊備份匯入）時，將 `mine`、`shaft`、`core` 的角色、地上道具與記點搬移到同層入口並只搬一次，保留全部裝備、任務、首領倒數與各角色獨立提示。

**Blocked by:** 03、04、05

**Status:** needs-triage

規格：[spec.md](../spec.md)

- [ ] 缺 `mineLayoutVersion` 時在驗證階段完成三張舊圖搬移（早於地上道具還原與記點檢查），完成後寫入 `mineLayoutVersion = 1`
- [ ] 地上道具保留剩餘時間；僅搬道具或記點時不發移動提示
- [ ] 角色有移動時設 `layoutMoveNotice = true`，多角色名冊先玩甲再選乙，乙仍看到提示
- [ ] 與 `dungeonLayoutVersion`、`experienceCurveVersion` 完全獨立判斷，不互相干擾
- [ ] 補齊單元測試（含 `mine-layout` 搬移、二次讀入不重搬、名冊提示）與相關 E2E
