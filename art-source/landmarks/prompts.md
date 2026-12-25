# 城門與回燈塔礁岩

2026-12-25 以 `codex exec` 的內建生圖各產生一張（專案 imagegen 額度用完，使用者同意改用）。洋紅底原稿與 `build.py` 收在本目錄：`build.py` 去背、分出兩個走向、把柱腳斜率校正到 2:1、切成左柱／拱／右柱，寫出 `public/` 的圖與 `src/data/gate-art.ts`。

`build.py` 需要 Pillow、NumPy、SciPy，在專案根目錄執行：

```
uv run --no-project --with pillow --with numpy --with scipy python art-source/landmarks/build.py .
```

## gates-stone.png（參考圖：`props/gate`、`props/tower`）

```
Use your built-in image generation tool to create ONE image and save it unmodified as ./gates-stone.png in the current directory. No code drawing, no external API, no files outside this directory, no post-processing.

Content: a game asset sheet with TWO separate isometric stone town gates, side by side, with a very wide empty gap between them. Canvas landscape (wide). Same art style, painterly rendering, stone colour, red banners with gold flame emblem, iron lanterns and materials as the attached reference images, but drawn in true 2:1 isometric (dimetric) projection like the attached square tower, NOT a front view.
Each gate = two identical slim square stone gate towers with small crenellations, joined high above by a stone arch. Under the arch the passage is completely open (you can see the magenta background through it). The opening is wide and tall: the clear gap between the towers is about twice the width of one tower. Keep the arch thin and high.
LEFT gate: the wall line runs diagonally from upper-left (rear tower, placed higher) down to lower-right (front tower, placed lower). The line joining the two tower bases has slope 1:2 (26.6 degrees).
RIGHT gate: the wall line runs the other diagonal, from lower-left (front tower, lower) up to upper-right (rear tower, higher), same 1:2 slope.
Both gates are lit from the upper left, same light direction as the references (do not simply mirror the lighting).
No ground plane, no road, no walls extending sideways, no cast shadow, no text.
Background: perfectly flat solid #FF00FF magenta everywhere, including inside the arch opening. No white outline, no glow halo.
If generation fails, report the exact error and stop.
```

## gates-harbour.png（參考圖：`props/mooring`、`props/sea-lamp`、`props/net-rack`）

```
Use your built-in image generation tool to create ONE image and save it unmodified as ./gates-harbour.png in the current directory. No code drawing, no external API, no files outside this directory, no post-processing.

Content: a game asset sheet with TWO separate isometric harbour gateways, side by side, with a very wide empty gap between them. Canvas landscape (wide). Same art style and painterly rendering as the attached reference images, in true 2:1 isometric (dimetric) projection, NOT a front view.
Each gateway = two identical sturdy weathered timber mast posts on small square stone footings, each with an iron lantern glowing warm, wrapped with thick rope, joined high above by one timber crossbeam with a hanging wooden fishing net swag, a small brass lamp in the middle and one blue pennant. It reads as the entrance of a fishing port. Under the beam the passage is completely open (magenta visible through). The clear gap between posts is wide: about twice the height of a person standing, and the posts are tall.
LEFT gateway: the crossbeam runs diagonally from upper-left (rear post, higher) down to lower-right (front post, lower). The line joining the two post footings has slope 1:2 (26.6 degrees).
RIGHT gateway: the other diagonal, from lower-left (front post, lower) up to upper-right (rear post, higher), same 1:2 slope.
Both lit from the upper left.
No ground plane, no road, no water, no cast shadow, no text.
Background: perfectly flat solid #FF00FF magenta everywhere. No white outline, no glow halo.
If generation fails, report the exact error and stop.
```

## reef-tower.png（參考圖：`props/beacon`、`props/canyon-rock`）

```
Use your built-in image generation tool to create ONE image and save it unmodified as ./reef-tower.png in the current directory. No code drawing, no external API, no files outside this directory, no post-processing.

Content: ONE single game asset in true 2:1 isometric (dimetric) projection, same art style and painterly rendering as the attached reference images: a lone old lighthouse tower of pale weathered stone standing on a small jagged reef of dark wet sea rocks. The tower is tall and slim (about 2.5 times as tall as the reef is high), slightly ruined, with a bright warm amber light burning in the lantern room under a dark blue-green conical roof, and a small wooden door at the base facing lower-right, with a short flight of stone steps going down the rocks toward the lower-right. The rocks are irregular, wider than the tower, with a few thin white sea-foam edges hugging the rock bottom. No boat, no dock, no water surface area, no cast shadow, no text. Lit from the upper left.
Background: perfectly flat solid #FF00FF magenta everywhere. No white outline, no glow halo.
If generation fails, report the exact error and stop.
```
