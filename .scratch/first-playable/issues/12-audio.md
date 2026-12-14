# 12: 音效與背景音樂

**What to build:** 打擊、升級、撿錢、稀有掉寶、死亡時有音效，背景有一首環境音樂；玩家可在選單靜音，設定被記住。

**Blocked by:** 05（掉寶、背包、裝備）

**Status:** resolved

- [x] 音效由核心事件流驅動，不在核心內播放（`src/render/audio/cues.ts` 把事件對到音效，e2e/audio.spec.ts 觀察）
- [x] 所有音訊為 CC0，來源與授權記錄在 repo 內的素材清單（`docs/assets.md`）
- [x] 靜音設定隨存檔保存（`src/core/mute.test.ts` 往返測試、e2e/audio.spec.ts 重新載入仍靜音）
- [x] 瀏覽器自動播放限制下，首次互動後開始播放音樂（e2e/audio.spec.ts 第一個測試）

參考：`.scratch/first-playable/spec.md`、`GLOSSARY.md`、`docs/adr/`。
