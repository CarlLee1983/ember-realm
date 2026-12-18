# 裂燼騎士披風圖集

四張透明原畫來自專案原版裂燼騎士參考圖，使用 imagegen 的高品質模式。模型與每份原畫收據的 SHA-256 見 sources.json。正背各 16 格，前兩排走路，後兩排攻擊。受擊圖上排為正面，下排為背面。每格保留完整人物，依連通區辨識跨格劍尖及披風。原尺寸與雙倍圖集各自從原畫取樣。

打包工具取自 Ember Realm play-v1-10 的 legacies、full 和 reactions，受擊圖改讀兩欄兩列。重現環境為 Node 24.21.0 及 ImageMagick 7.1.2-8 Q16-HDRI。於此目錄執行下列指令，可先在獨立目錄比對八份輸出。需要更新遊戲資產時，把目的地換成遊戲的 public 目錄。

```sh
dest=$(mktemp -d)
pnpm exec node pack.cjs "$dest"
(cd "$dest" && shasum -a 256 -c -) < outputs.sha256
```
