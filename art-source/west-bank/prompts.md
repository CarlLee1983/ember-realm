# 鏽蝕荒原西岸插圖

2026-12-25 以 `codex exec` 的內建生圖產生：專案 imagegen 回報「Provider HTTP 錯誤 429: You have no credits remaining」。參考圖依序是 `art-source/maps/wastes.png`（畫風）與 `art-source/maps/shoal.png`（鹽岸與水面）。使用者看過樣張後確認採用。

原稿是同目錄的 `west.png`（1823 × 863）。從遊戲根目錄重建成品：

```sh
magick art-source/west-bank/west.png -filter Lanczos -resize 1280x600^ -gravity center -extent 1280x600 -strip public/illustrations/maps/wastes-west.png
```

## 提示詞

```text
A wide 2D game landscape illustration for a fantasy RPG region called "rust waste, west bank". Match the first reference image exactly in rendering style, isometric-ish elevated camera angle, painterly high-detail finish, scale and warm rust palette; use the second reference only for how the salt shore and water look.
Scene: a rust-coloured ash plain with old iron debris, crossed from right to left by a two-tile-wide pale paved highway that runs on toward a salt coast at the left edge. White salt crust creeps in over the rust soil toward the left. The northern (top) edge is a slow, wide downstream river with muddy banks and dry reeds. A thin gravel footpath loops off the highway to the south. Low dry cliffs along the bottom edge. A few dead shrubs, half-buried iron plates and driftwood.
No characters, no creatures, no buildings, no text, no UI, no border. Fill the whole frame edge to edge.

Use your built-in image generation tool to create this as ONE wide landscape image (aspect about 1792x848). Save the final PNG as west.png in the current directory. Do not draw it with code, and do not create other files.
```
