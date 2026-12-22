# 褐鬃蠻妖圖集

本作原創怪物。四張透明原畫由專案的 imagegen（`gpt-image-2.6-sunburst`，高品質、透明背景）生成：`portrait` 是使用者選定的立繪，`walk`、`attack`、`recoil` 都以它為 `--ref`。提示文是同名的 `.txt`，收據是 `.receipt.json`，原稿雜湊與對位參數在 `sources.json`。生成圖沒有標示為 CC0。

圖集 4 × 4：前八格行走（`sources.json` 的 `order` 重排過原稿格序），後八格依序是扛棒待機、起手、舉棒、過頂、下揮、觸地（第 13 格，以 0 起算）、收勢、扛回肩上。受擊圖左格後仰、右格回穩。圖鑑大圖、步態預覽與 32 像素圖示取第九格。砸地兩格的棒頭低於腳底，以雙腳對位。

打包需要 Node.js 與 ImageMagick 7。於此目錄執行下列指令，可先在獨立目錄比對六份輸出。需要更新遊戲資產時，把目的地換成遊戲的 `public` 目錄。

```sh
dest=$(mktemp -d)
node pack.cjs "$dest"
(cd "$dest" && shasum -a 256 -c -) < outputs.sha256
```
