# 地景取樣圖

這 19 張 PNG 是 1792 × 840 高解析地景。前 14 張是燼境 v1.10 的成品，原存於 `public/detail/maps/`。引燈海岸的五張原稿由專案 imagegen 生成，從 1792 × 848 上下各裁 4 像素。所有原圖的 SHA-256 見 `sources.sha256`。標準備援圖仍在 `public/illustrations/maps/`。

`src/render/map-decor.ts` 的 `paintMosaic` 只取原畫中央一塊。向外取整並在每側多留 4 像素供插值，field、marsh、canyon 取 `575x275+647+313`，其餘含 meadow 取 `792x356+486+239`。只做整數裁切，不重採樣。

在遊戲根目錄用 Node 24.21.0、ImageMagick 7.1.2-8 Q16-HDRI 重建並比對。腳本會檢查原圖雜湊，解碼兩份 PNG，逐列比對裁切範圍內的 RGB。最後用 diff 檢查發行檔案逐位元一致。

```sh
dest=$(mktemp -d)
pnpm exec node art-source/maps/pack.cjs "$dest"
diff -r public/detail/maps "$dest"
```

更新遊戲素材時把輸出目錄換成 `public/detail/maps`。若需還原，將本目錄完整 PNG 複製回該處即可。
