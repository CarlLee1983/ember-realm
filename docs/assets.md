# 素材清單

遊戲裡用到的第三方素材一律 CC0（公眾領域貢獻宣告，不要求標示出處，商用也可以）。新增或替換素材時在這裡補一列：檔案路徑、來源、作者、授權、取得日期。授權依來源頁面或隨附的 License.txt 確認過才放進 repo。

## 音訊

取得日期都是 2026-12-14。Kenney 的三個素材包隨附的 License.txt 寫明 Creative Commons Zero, CC0（http://creativecommons.org/publicdomain/zero/1.0/）；背景音樂的 OpenGameArt 頁面授權欄標為 CC0（`license-name` 為 CC0）。檔案由原始素材包原封複製，未轉檔、未剪輯，只改了檔名。

| 檔案 | 原檔名 | 來源 | 來源網址 | 作者 | 授權 | 用途 |
| --- | --- | --- | --- | --- | --- | --- |
| `public/audio/hit.ogg` | `knifeSlice.ogg` | Kenney RPG Audio | https://kenney.nl/assets/rpg-audio | Kenney Vleugels (Kenney.nl) | CC0 1.0 | 玩家打中怪物 |
| `public/audio/hurt.ogg` | `impactSoft_heavy_000.ogg` | Kenney Impact Sounds | https://kenney.nl/assets/impact-sounds | Kenney (Kenney.nl) | CC0 1.0 | 怪物打中玩家 |
| `public/audio/level-up.ogg` | `powerUp12.ogg` | Kenney Digital Audio | https://kenney.nl/assets/digital-audio | Kenney (Kenney.nl) | CC0 1.0 | 升級 |
| `public/audio/coin.ogg` | `handleCoins.ogg` | Kenney RPG Audio | https://kenney.nl/assets/rpg-audio | Kenney Vleugels (Kenney.nl) | CC0 1.0 | 撿到金幣 |
| `public/audio/rare-drop.ogg` | `impactBell_heavy_000.ogg` | Kenney Impact Sounds | https://kenney.nl/assets/impact-sounds | Kenney (Kenney.nl) | CC0 1.0 | 稀有以上的道具掉落 |
| `public/audio/death.ogg` | `lowDown.ogg` | Kenney Digital Audio | https://kenney.nl/assets/digital-audio | Kenney (Kenney.nl) | CC0 1.0 | 玩家死亡 |
| `public/audio/ambient.ogg` | `dungeon002.ogg` | OpenGameArt「Dungeon Ambience」 | https://opengameart.org/content/dungeon-ambience | yd（OpenGameArt 使用者） | CC0 1.0 | 背景音樂（約 3 分 26 秒，循環播放） |

音訊由 `src/render/audio/` 播放，檔名與音量在 `src/data/audio.ts`。
