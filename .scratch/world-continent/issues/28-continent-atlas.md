# 28: 世界地圖的「大陸」頁

**What to build:** 玩家在戶外打開世界地圖，先看到整塊大陸與自己的位置，點一區就進入原本的單區頁。

**Blocked by:** 20（風鳴高地與東側小徑）、21（焦風峽谷與聖殿入口）、23（折桅船塢、水道與回燈塔入口）、26（航線）

**Status:** ready-for-agent

規格：[spec.md](../spec.md)

- [x] 顯示大陸縮圖、四個據點、各區名稱與等級段、官道與小徑、地監入口、航線與自己的位置（`src/continent.test.ts`、`e2e/continent-atlas.spec.ts`「戶外打開先見大陸頁」、截圖 `28-evidence/`）
- [x] 在戶外打開先顯示大陸頁；在獨立場景打開仍先顯示目前場景，並可切到大陸頁（`e2e/continent-atlas.spec.ts` 前兩項）
- [x] 點一區進入單區頁，單區頁與小地圖不變（同檔「點地圖上的區、標籤、入口與清單」；`e2e/field-guides`、`stairs`、`minimap` 通過）
- [x] 沒去過的地方也全部顯示；下樓口仍要找到才標示（`src/continent.test.ts`「沒找到的下樓口」）
- [x] 內容由世界資料產生，供官網共用（`src/continent.test.ts` 的正式世界與 compassWorld；`continent.ts`、`continent-chart.ts` 的 import 鏈只到 `src/core/` 純函式、`atlas-chart.ts`、`continent-labels.ts`）
- [x] 地名與標示在支援的視窗大小下不互相遮住，鍵盤可操作（`e2e/continent-atlas.spec.ts` 七種大小 × 三個位置、600×800 引線一項、鍵盤一項；截圖見 `28-evidence/`）

## Comments

- 2026-12-25 打開耗時（headless Chromium、1920×1080、本機 load 約 15）：第一次 120–156 ms，再次 58–85 ms。量法是按下「世界地圖」到讀得到第一個大陸標籤的版面；地形圖每個世界只算一次。
- 「五處入口」是五座獨立場景；地城與熄火礦坑各有兩個門口，圖上共 7 個記號、各帶一個標籤。
- 據點不另放圖釘，以範圍框加名稱表示，免得和站在城裡的自己重疊。
- 橫向小圖（比例小於 2）標籤改排地圖兩側並拉引線；直向圖就近排，引線和標籤交疊的那幾個挪到最前面重排（600×800 打開約 190–260 ms，1920×1080 約 40–130 ms，量測時 load 約 20）。
- `continentOf` 的 `routes` 一條航線只列一次；大陸圖與圖例的樣式在 `src/continent.css`，官網（票 29）載入同一份。
