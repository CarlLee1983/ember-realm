# 餘燼之地素材清單

## 攻擊游標、施法游標與飛行特效

滑鼠移到可攻擊的怪物時，顯示 `public/illustrations/ui/attack-sword.png`。這把銀白短劍由專案 imagegen（`gpt-image-2.6-sunburst`）原創，經 ImageMagick 縮製為 32 × 32 透明 PNG。點擊熱點在左上方的劍尖（1, 1）。點擊後的鎖定標記仍用鐵劍道具圖示。

施法的金環與指向怪物的紅環採地格的 2:1 斜視投影，由 `src/render/overlay/overlay.css` 內嵌 SVG 繪製。火矢、火球、烈焰風暴、冰封、睡眠、沉默的飛行動畫由 `src/render/flight-spell.ts` 在遊戲內繪製，每種六幀，抵達怪物時彈體消失。這些效果為本作原創，沒有引入外部圖檔。

## 角色、場景與介面

2026-12-17 至 19 日，餘燼之地設計工作區用專案 imagegen 和本作既有設計製作整身原畫、地景、道具與介面。正式版採用 v1.10 的成品，加上新繪的裂燼披風、風主羽氅、水岸與岩層。原畫採用 `gpt-image-2.6-sunburst`。生成圖片沒有標示為 CC0。舊版 DCSS 圖塊與產圖腳本可在 `2ca9e039` 的歷史紀錄查閱。

| 遊戲資料夾 | 內容 |
| --- | --- |
| `public/illustrations/` | 1065 張立繪、場景物件、介面、圖鑑與示範素材 |
| `public/art/`、`public/detail/` | 685 張標準尺寸圖與 799 張高解析圖，供場景、道具、裝備、技能及特效使用 |
| `public/motion/` | 257 個基本外觀與 40 張附加姿勢預覽圖 |
| `public/frames/`、`public/frames-hd/` | 349 組整身動作的標準、高解析雙版本，每組八格移動、八格出手或招呼 |
| `public/reactions/` | 317 組受擊與回穩動作，包括 100 組職業武器、49 組形態、156 組怪物、12 組同伴 |
| `public/sigils/` | 48 枚透明狀態圖示。14 種增益物品、21 種技能來源、3 種個人狀態、10 種負面狀態 |

守爐衛的單手劍採用本作原畫作為參照，以專案 imagegen 重繪男女、持盾與空副手、正背面各八格的待機與揮砍。餘燼長劍沿用對應動作另繪發光劍身。每組保留前八格行走，依支撐腳對位後輸出高解析與普通圖集。普通鋼劍的劍根與尖端由 `src/render/warden-blade.ts` 逐格對位。

裂風翼龍、九首澤蛇、噬岩巨蜈與墮翼石像鬼為本作原創。用專案 imagegen 的 `gpt-image-2.6-sunburst` 製作透明原畫，再以同一圖集為參照生成受擊與回穩姿勢。依輪廓切出各格，以腳點或飛行高度對齊動作，輸出八格移動、八格攻擊與兩格受擊。裂風吐息的雙股氣流由 `src/render/flight-spell.ts` 繪製。守爐衛普通單手劍的鋼面和金色劍根由 `src/render/warden-blade.ts` 依姿勢逐格定位。

主角六職各有男女外觀。一般與變身角色、獵物、同伴及 26 位居民共用整身逐格繪製流程，每張圖集最多 16 格。受擊另用雙格原畫。44 種卷軸獵物採用對應形態的圖集。影子由 `src/render/actor-shadow.ts` 按當格透明輪廓和步態投在地表，劍光與弓箭則由畫面層另行繪製。

八種人型獵物與地獄犬的立繪、整身動作及受擊圖由專案的 imagegen（`gpt-image-2.6-sunburst`）生成。赤羽神射以本作的 `merc-keep-marksman` 為造型參考，加入紅羽與新服飾。其餘依原創描述繪製。以 Node 和 ImageMagick 分格、去背並對齊落腳點，整身圖集每組 4 × 4 格，高解析版 1280 × 1152、標準版 640 × 576，受擊雙格 640 × 288。

敵方法術的火、冰、雷、毒、纏縛、風、催眠、沉默與奧術效果，以及地獄犬的六格吐焰圖集 `hellfire`，也由同一流程生成。地面預警、吐焰方向和雷電、毒液的飛行軌跡由畫面層繪製。地城的礦脈、石座、坑壁與牆燈沿用原地圖素材，依障礙格和通路決定位置。

### 地城與沉鐘墓廊

鏽劍骷髏、斷盾骷髏和殘弓骷髏依序共用本作骷髏劍士、盾衛與弓手的整身圖集、受擊動作和骨響。三張 32 像素圖示由對應形態立繪以 ImageMagick 的 Lanczos 濾鏡縮製。

爐腹食人魔由專案 imagegen（`gpt-image-2.6-sunburst`）依原創描述繪製。1536 × 1920 透明圖集分四欄五列，取八格行走、八格待機與揮棒、兩格受擊與回穩。以雙腳對位，讓砸下的棒頭低於腳底。圖鑑採用第九格。擊中音用既有肉身材質搭配低吼。原稿、提示文、收據、分格腳本與校驗清單另存設計工作區。

褐鬃蠻妖由專案 imagegen（`gpt-image-2.6-sunburst`）按原創描述繪製立繪，再以立繪為參照生成行走、出手與受擊原稿。圖集、受擊雙格、圖鑑大圖、步態預覽與圖示由打包腳本輸出。受擊與打擊聲沿用既有毛皮材質、鈍器與低吼合成音，沒有新增音檔。原稿、提示文、收據、腳本與校驗清單收在 [art-source/brown-mane-brute](../art-source/brown-mane-brute/README.md)。這些生成圖沒有標示為 CC0。

敵方範圍預警由 `src/render/cast-warning.ts` 按實際受擊範圍繪製。地面痕跡由 `src/render/cast-ground.ts` 依屬性畫裂痕、霜晶、風旋、毒泡、鎖鏈或法陣，同色光圈表示倒數。地獄犬的吐息另以箭頭指示方向。

### 航線船夫

渡口船夫 `ferry-ferryman` 與引燈港船夫 `port-ferryman` 共用同一個本作原創造型，`public/illustrations/npcs/`、`public/frames/npcs/`、`public/frames-hd/npcs/`、`public/motion/npcs/` 各一份依 id 命名的相同複本。imagegen 額度用完（2026-12-25），使用者同意改用 Codex 內建生圖，以船具商 `ferry-chandler` 的圖集為畫風參考；4 × 4 動作圖集與單張站姿換洋紅底生成後，用腳本去背、分格、對齊腳底並縮放，圖集來自動作原稿，立繪與圖鑑大圖來自單張站姿。這些生成圖沒有標示為 CC0。提示詞、洋紅底原稿與裁切腳本 `build.py` 收在 [art-source/ferryman](../art-source/ferryman/prompts.md)。`ferryman` 身分的備援圖用 `actors/quest-giver`。

### 官道與小徑

官道舊鋪石 `terrain/trail-paving`、小徑碎石土路 `terrain/trail-gravel` 與路邊石塊 `terrain/trail-stones` 是本作原創素材。imagegen 額度用完（2026-12-25），使用者同意改用 Codex 內建生圖，以本作地景原畫為畫風參考。兩張材質用腳本沿色差最小的縫接成可拼貼的 384 × 384，石塊去除洋紅底後排成 4 × 2；`public/detail/terrain/` 是遊戲用圖，`public/art/terrain/` 是長寬各半的備援圖。遊戲裡依各地貌逐像素染色。這些生成圖沒有標示為 CC0。提示詞、原稿與 `build.py` 收在 [art-source/trails](../art-source/trails/prompts.md)。

### 據點城門與回燈塔礁岩

石塔拱門 `gate-stone`（爐火鎮、餘燼渡、灰冠堡）、港口木樑門 `gate-harbour`（引燈港）與外海礁岩上的燈塔 `reef-tower` 是本作原創圖。imagegen 額度用完（2026-12-25），使用者同意改用 Codex 內建生圖，以現有城門、塔樓、纜樁、海燈與燈塔為畫風參考，洋紅底生成後用腳本去背與縮放。這些生成圖沒有標示為 CC0。提示詞、原稿與 `build.py` 收在 [art-source/landmarks](../art-source/landmarks/prompts.md)。兩張門的圖集依走道走向各一幅，每幅切成左柱、拱、右柱，切片位置寫進 `src/data/gate-art.ts`；圖集在 `public/detail/props/` 與 `public/illustrations/props/` 放同一個檔案，燈塔則是兩種尺寸。

### 引燈海岸

2026 年 12 月 20 日用專案 imagegen（`gpt-image-2.6-sunburst`）按原創描述生成 44 張原稿。五張地景、30 張角色圖集、七張裝備與材料圖集、一張港岸物件圖集與一張遠船，經 Node.js 和 ImageMagick 分格、定位及轉尺寸後，新增 502 張遊戲用 PNG。這些生成圖沒有標示為 CC0。

角色包含六名港口居民、兩名傭兵和 22 種生物。角色圖集前八格移動，後八格出手或招呼。生物與傭兵另取兩格作受擊與回穩。圖鑑大圖從高解析圖集第九格製作。102 種物品各有 32、48 和 144 像素版本。十個場景物件各有 192 和 384 像素版本。原稿、分格腳本和校驗清單另存設計工作區，不會打包到遊戲。

### 地景取樣圖

19 張 1792 × 840 高解析地景原圖與 SHA-256 清單保存在 [art-source/maps](../art-source/maps/README.md)。遊戲的 `public/detail/maps/` 僅保留實際取景及四周至少 4 像素的原畫，無損裁切後沿用原檔名。`public/illustrations/maps/` 保留完整 1280 × 600 備援圖。重建和 RGB 驗證指令見上述說明。

熄火礦坑擴建層 `public/detail/maps/shaft.png` 與 `core.png`（792 × 356，備援圖 `public/illustrations/maps/` 1280 × 600）以 `public/illustrations/maps/mine.png` 為參照，透過專案 imagegen（`gpt-image-2.6-sunburst`）原創生成潮濕石板晶粉礦道（深井礦軌）與玄武岩熔渣（熔核監工層）地景，並以 ImageMagick Lanczos 縮製。

鏽蝕荒原西岸的插圖 `public/illustrations/maps/wastes-west.png`（1280 × 600，官網圖鑑用）是本作原創圖。imagegen 額度用完（2026-12-25），使用者同意改用 Codex 內建生圖，以本作荒原與鹽風灘地景原畫為參考，並以 ImageMagick Lanczos 裁縮。這張生成圖沒有標示為 CC0。提示詞、原稿與重建指令收在 [art-source/west-bank](../art-source/west-bank/prompts.md)。

### 裂燼披風

角色立繪、正背面動作、受擊共四張獨立原稿，以及重建腳本和 SHA-256 清單，收在 [art-source/knell-knight](../art-source/knell-knight/README.md)。每一格都包含完整的角色、披風、甲冑與劍。更新圖集後，核對 `src/render/knell-light.ts` 的正反面劍刃位置。

正式遊戲與封裝只讀取已產出的素材。v1.10 的其餘製作原稿、提示、收據及圖集工具封存於設計工作區 `prototypes/ember-play-v1.10.tar.gz`。該封存檔的 SHA-256 為 `6c5a5bc03c80499ecba826243b18955e9aa72fe1d6a7587b9420215bbef5c372`，不含本次新繪的披風。

### 風主羽氅

風主羽氅是裝備圖示。以本作的風主板甲、風主戰錘和灰羽風行披風為參考，獨立繪製一張 1024 × 1024 透明原畫。原畫與[生成紀錄](../art-source/galelord-mantle/source.json)同放在 `art-source/galelord-mantle/`。使用 ImageMagick 7.1.2-8 的 Lanczos 取樣，保留整張原畫的透明輪廓。

```sh
magick art-source/galelord-mantle/galelord-mantle.png -filter Lanczos -resize 144x144 -strip PNG32:public/detail/items/galelord-mantle.png
magick art-source/galelord-mantle/galelord-mantle.png -filter Lanczos -resize 48x48 -strip PNG32:public/illustrations/items/galelord-mantle.png
magick art-source/galelord-mantle/galelord-mantle.png -filter Lanczos -resize 32x32 -strip PNG32:public/art/items/galelord-mantle.png
```

### 水岸與岩層

七張原稿與標準尺寸圖的路徑、尺寸、提示、用量及 SHA-256 見 [地形素材紀錄](../art-source/terrain/sources.json)。高解析圖直接使用原始 PNG。標準圖用 ImageMagick 的 Lanczos 取樣，長寬各縮為四分之一。

| 素材 | 畫面用途 |
| --- | --- |
| `spring-water`、`riverbed`、`bank-flora` | 水面、淺灘、池底、岸草與蓮葉。河床碎石也用於野外土路 |
| `pier-oak`、`mooring` | 餘燼渡木棧道與繫纜柱 |
| `strata`、`ridge-growth` | 岩壁層理、山脊、灌木、草石與乾地岩叢 |

### 地下城石構與道具

地城、沉鐘墓廊與封印地庫共用的七張原創等角素材，由專案 imagegen（`gpt-image-2.6-sunburst`）獨立生成後，以 ImageMagick Lanczos 縮製為 `public/detail/props/` 與 `public/illustrations/props/` 兩套尺寸（高解析與回退圖）。

| 素材 | 尺寸（高解析／標準） | 畫面用途 |
| --- | --- | --- |
| `dungeon-masonry`、`dungeon-cap` | 512×512／256×256 | 無縫石砌牆面與岩土斷面牆頂 |
| `stairs-down`、`stairs-up` | 384×384／192×192 | 礦坑支線的層間石階入口；`stairs-up` 另用於地城 1F 回野外的兩個出口 |
| `iron-grate` | 384×384／192×192 | 監牢鐵柵石窗（斜投至牆面） |
| `wall-sconce` | 384×384／192×192 | 鍛鐵壁燈火把 |
| `dungeon-bones` | 384×384／192×192 | 牆角碎石、骸骨與鏽蝕鐵鍊地貼 |

地城四層嵌進牆裡的上下樓石階 `stairwell-up`（512×146）、`stairwell-down`（512×310）是去背圖集，由本專案離線腳本 `node tools/bake-stairwells.mjs` 合成（自製程式，未生圖，沒有提示檔）。石面取自上表的 `dungeon-masonry`，授權同該素材。只含拱圈、門柱、洞內與石階，牆面用遊戲自己的牆，載入後依樓層的牆面色調染色。切片位置同時寫進 `src/data/stairwell-art.ts`。兩套尺寸目錄放同一個檔案。樣式依工單 19 定案的樣張重寫。

封印地庫首領房的石拱門 `boss-arch`（512×554）是去背圖集，由本專案離線腳本 `node tools/bake-boss-arch.mjs` 合成（自製程式，未生圖，沒有提示檔）。石面取自上表的 `dungeon-masonry`，授權同該素材；砌縫、拱圈石與受光由腳本計算，載入後依樓層的牆面色調染色。切片位置同時寫進 `src/data/boss-arch-art.ts`。兩套尺寸目錄放同一個檔案。

沉鐘墓廊石磚接洞窟的石門框 `gate-frame`（512×430）是去背圖集，由本專案離線腳本 `node tools/bake-gate-frame.mjs` 合成（自製程式，未生圖，沒有提示檔）。石面取自上表的 `dungeon-masonry`，授權同該素材。兩個走向的門框在同一張圖集，載入後依樓層的牆面色調染色。切片位置同時寫進 `src/data/gate-frame-art.ts`。兩套尺寸目錄放同一個檔案。

拱門與門框共用的方塊幾何與受光在 `tools/bake-masonry.mjs`；三支烘焙腳本的取樣、PNG 讀寫與圖集排版在 `tools/bake-lib.mjs`。

同層庫房的大型物件沿用既有陳設原圖，載入時另存降飽和、壓暗的紫色調副本（`src/render/graded-texture.ts`），沉鐘墓廊的大型物件同樣另存壓灰壓暗的副本，原圖與其他地圖不變；石道鋪面同樣在載入時用 `dungeon-masonry` 繪製。

```sh
# 無縫牆面與牆頂紋理
magick <src>.png -filter Lanczos -resize 512x512 -strip PNG32:public/detail/props/<name>.png
magick <src>.png -filter Lanczos -resize 256x256 -strip PNG32:public/illustrations/props/<name>.png
# 透明道具
magick <src>.png -filter Lanczos -resize 384x384 -strip PNG32:public/detail/props/<name>.png
magick <src>.png -filter Lanczos -resize 192x192 -strip PNG32:public/illustrations/props/<name>.png
```

#### 地城 1F、2F 與沉鐘墓廊後段的天然洞窟

原稿與提示檔在 `art-source/dungeon-cave/`（`<名稱>.png`、`<名稱>.prompt.txt`）。都是原創 AI 生圖，沒有使用第三方素材。

| 原稿 | 生圖方式 | 成品 |
| --- | --- | --- |
| `rock`、`ground` | 沿用工單 19 原型的貼圖，Codex 內建生圖（模型版本未記錄） | 岩壁圖塊、地面與深處暗岩貼圖 |
| `forge-dead` | 2026-12-24 以 `codex exec` 的內建生圖產生：專案 imagegen 回報「Provider HTTP 錯誤 429: You have no credits remaining」 | `props/forge-dead`（384×384／192×192）：2F 熄掉的大爐 |
| `cinder-anvil` | 同上 | 裁成 `props/cold-anvil` 與 `props/cinder-heap`（同尺寸）：2F 的鐵砧與煤渣堆 |

道具去邊後縮放、腳底對齊；大爐與煤渣堆再往場景色調靠（R×1.2、G×0.96、B×0.76）。

沉鐘墓廊（`crypt`）沒有新原稿：岩壁與地面用同一組 `rock`、`ground` 照樓層配色烘焙，大型物件沿用既有陳設原圖、載入時染色。授權同上。

熄火礦坑 1F（`mine`）與深井礦軌後段（`shaft`）同樣複用 `rock`、`ground` 原稿，依定案色票（暖棕土岩與冷藍晶脈）以 `node tools/bake-caves.mjs` 烘焙至 `public/detail/caves/{mine,shaft}/`；2F 石砌礦軌與 3F 熔核監工層（`core`）沿用既有 `stairwell`、`gate-frame`、`boss-arch`、`dungeon-masonry` 與陳設原圖，載入時套用 `shaftGrade`／`coreGrade` 調色（`src/render/graded-texture.ts`），沒有新增第三方圖檔。

熄燈聖殿三層（`temple`、`sanctum`、`altar`）全部複用既有石磚、`stairwell`、`boss-arch`、`dungeon-masonry` 與陳設原圖，載入時套用 `templeGrade`／`sanctumGrade`／`altarGrade` 調色（`src/render/graded-texture.ts`），沒有新增任何 `public/` 原圖或第三方圖檔。

逆潮水道兩層（`sluice`、`cistern`）同樣複用既有海岸水域、銅邊支渠、石磚、`stairwell`、`boss-arch`、`dungeon-masonry` 與陳設原圖，2F `cistern` 載入時套用 `cisternGrade` 調色（`src/render/graded-texture.ts`），沒有新增任何 `public/` 原圖或第三方圖檔。

回燈塔七層（`tower`、`tower-2f`～`tower-6f`、`tower-top`）同樣全部複用既有海岸海霧、石磚、`stairwell`、`dungeon-masonry` 與陳設原圖，2F–6F 載入時依序套用 `tower2fGrade`～`tower6fGrade` 調色（`src/render/graded-texture.ts`），沒有新增任何 `public/` 原圖或第三方圖檔。

岩壁與地面的成品在 `public/detail/caves/<地圖>/`，由離線腳本 `node tools/bake-caves.mjs` 合成（需要 `cwebp`），切片位置寫進 `src/data/cave-art.ts`。清單裡的指紋涵蓋地形、配置、兩張貼圖與烘焙程式（`src/render/cave-signature.ts`），任一改了沒重跑，`cave-shape.test.ts` 就紅。樓口另有嵌在岩壁上的 `stairwell-up-cave`、`stairwell-down-cave`，與石磚版同由 `node tools/bake-stairwells.mjs` 合成。只有高解析一套。

### 開放地圖環境與荒原斷牆（野外、鏽蝕荒原）

野外與鏽蝕荒原視覺標竿翻修新增七張原創等角素材，由專案 imagegen（`gpt-image-2.6-sunburst`）獨立生成後，以 ImageMagick Lanczos 縮製為 `public/detail/props/` 與 `public/illustrations/props/` 雙尺寸（高解析與回退圖）。

| 素材 | 尺寸（高解析／標準） | 畫面用途 |
| --- | --- | --- |
| `field-ground-details` | 1536×768／768×384 | 3×2 野外地表細節圖集（野花草叢、苔石、倒木、路標木樁、蕨草枯葉、焦枯樹樁） |
| `oak-tree` | 384×384／192×192 | 野外暖綠老橡樹 |
| `dead-pine` | 384×384／192×192 | 野外深處暗色半枯冷杉 |
| `wastes-ruin-masonry` | 512×512／256×256 | 無縫風化鏽蝕斷牆材質（斜投至等角連續牆面） |
| `wastes-relics` | 1536×768／768×384 | 3×2 鏽蝕荒原殘骸圖集（巨齒輪、傾倒礦車架、路標火盆柱、瓦礫堆、玄武岩、巨獸肋骨與鏽鏈） |
| `dungeon-entrance` | 384×384／192×192 | 野外兩處地城石砌拱門入口（西側小徑旁、南端小徑盡頭） |
| `mine-entrance` | 384×384／192×192 | 鏽蝕荒原兩處熄火礦坑木樑坑口（荒原南端、山脊東側） |

```sh
# 無縫斷牆材質
magick <src>.png -filter Lanczos -resize 512x512 -strip PNG32:public/detail/props/<name>.png
magick <src>.png -filter Lanczos -resize 256x256 -strip PNG32:public/illustrations/props/<name>.png
# 透明單體道具
magick <src>.png -filter Lanczos -resize 384x384 -strip PNG32:public/detail/props/<name>.png
magick <src>.png -filter Lanczos -resize 192x192 -strip PNG32:public/illustrations/props/<name>.png
# 3×2 透明圖集
magick <src>.png -filter Lanczos -resize 1536x768 -strip PNG32:public/detail/props/<name>.png
magick <src>.png -filter Lanczos -resize 768x384 -strip PNG32:public/illustrations/props/<name>.png
```

## 音訊

下表七段音訊的取得日期都是 2026-12-14。Kenney 的三個素材包隨附的 License.txt 寫明 Creative Commons Zero, CC0（http://creativecommons.org/publicdomain/zero/1.0/）。背景音樂的 OpenGameArt 頁面授權欄標為 CC0（`license-name` 為 CC0）。檔案由原始素材包原封複製，未轉檔、未剪輯，只改了檔名。

| 檔案 | 原檔名 | 來源 | 來源網址 | 作者 | 授權 | 用途 |
| --- | --- | --- | --- | --- | --- | --- |
| `public/audio/hit.ogg` | `knifeSlice.ogg` | Kenney RPG Audio | https://kenney.nl/assets/rpg-audio | Kenney Vleugels (Kenney.nl) | CC0 1.0 | 玩家打中怪物 |
| `public/audio/hurt.ogg` | `impactSoft_heavy_000.ogg` | Kenney Impact Sounds | https://kenney.nl/assets/impact-sounds | Kenney (Kenney.nl) | CC0 1.0 | 怪物打中玩家 |
| `public/audio/coin.ogg` | `handleCoins.ogg` | Kenney RPG Audio | https://kenney.nl/assets/rpg-audio | Kenney Vleugels (Kenney.nl) | CC0 1.0 | 撿到金幣 |
| `public/audio/rare-drop.ogg` | `impactBell_heavy_000.ogg` | Kenney Impact Sounds | https://kenney.nl/assets/impact-sounds | Kenney (Kenney.nl) | CC0 1.0 | 稀有以上的道具掉落 |
| `public/audio/epic-drop.ogg` | `impactBell_heavy_001.ogg` | Kenney Impact Sounds | https://kenney.nl/assets/impact-sounds | Kenney (Kenney.nl) | CC0 1.0 | 史詩道具掉落（比稀有掉落更厚重的鐘聲） |
| `public/audio/death.ogg` | `lowDown.ogg` | Kenney Digital Audio | https://kenney.nl/assets/digital-audio | Kenney (Kenney.nl) | CC0 1.0 | 玩家死亡 |
| `public/audio/ambient.ogg` | `dungeon002.ogg` | OpenGameArt「Dungeon Ambience」 | https://opengameart.org/content/dungeon-ambience | yd（OpenGameArt 使用者） | CC0 1.0 | 背景音樂（約 3 分 26 秒，循環播放） |

音訊由 `src/render/audio/` 播放，檔名與音量在 `src/data/audio.ts`。

### 原創升級、打擊、施法與傳送音效

`public/audio/level-up.ogg` 由 `tools/make-ascension.cjs` 合成。低鼓和敲鐵聲先響，接著出現和聲、風聲及火星尾韻。全長約 1.89 秒，48 kHz 立體聲。執行 `pnpm exec node tools/make-ascension.test.cjs` 可用 FFprobe 與 FFmpeg 核對實際封裝音檔的聲道、峰值、單聲道混音與尾音。

`public/audio/strikes/` 的 102 段音效由 `tools/make-foley.cjs` 合成。14 種怪物受擊材質、3 種額外的角色受擊聲、8 種命中攻擊聲、喪鐘騎士專用的揮刀聲、弓弦聲與 7 組受傷叫聲各有三種變化。肉身偏低沉，石塊有碎裂尾音，金屬保留短促共鳴。蜘蛛、亡者、巨獸、翼龍、蛇、石像鬼和蜈蚣各用不同叫聲。同批命中最多一聲，叫聲至少間隔 650 毫秒，同類至少間隔 1.8 秒。一般角色依穿戴選用未穿甲的悶響、輕甲的布料聲、中甲或盾牌的緩衝聲、重甲或重盾的短金屬聲。變身沿用該形態的材質。實戰會依武器、目標與怪物體型調整組合和音高，設定見 `src/data/impact-profiles.ts` 與 `src/render/audio/impacts.ts`。

`knell-swing-1` 到 `knell-swing-3` 是揮刀時的破風聲。每段約四分之一秒，48 kHz 單聲道。變身後與野生喪鐘騎士共用，預定接觸前 115 毫秒起音。命中時再依目標材質疊加撞擊聲，落空只留下揮刀聲。

`bowstring-1` 到 `bowstring-3` 是玩家放箭的弓弦聲，由弦打弓身的短響、低頻餘震和箭離弦的風聲組成。放弦當幀播放，射空也播。

命中鎖獄衛、熔鐵巨像等金屬目標時，`metal-1` 到 `metal-3` 輪流播放。起音由短促的鋼刃碰撞和擦過裝甲的細響組成，尾音保留較高的泛音。測試會檢查前 20 毫秒的高頻能量和 90 到 110 毫秒之間的低頻共鳴。角色穿重甲挨打時仍用另一組 `plate` 音效。

`public/audio/recall.ogg`（回城卷）、`hearth.ogg`（歸途戒指）、`waystone.ogg`（據點傳送）由 `tools/make-travel.cjs` 合成。三段皆為 48 kHz 立體聲，音色隨收光與落地變化。

角色接近首領時播放的 `public/audio/boss-entrance.ogg` 由 `tools/make-boss-entrance.cjs` 合成。兩記低鼓相隔 360 毫秒，號角以五度疊奏，尾音加入立體聲殘響。全長約 2.15 秒，48 kHz 雙聲道。

`public/audio/spells/` 下的 11 段音效由 `tools/make-spells.cjs` 以固定種子的振盪器、濾波噪音與立體聲反射合成，採 48 kHz 立體聲 Ogg Vorbis。八組施法聲分別對應奧術、火焰、冰霜、風雷、毒、治療、守護和咒術，另有敵方蓄力、地獄犬吸氣與噴火。執行 `pnpm exec node --test tools/make-spells.test.cjs` 可驗證音檔。

這些音效為本作原創，沒有使用外部錄音或遊戲取樣。合成程式以 FFmpeg 或 VLC 編碼為 Ogg Vorbis。播放邏輯見 `src/render/audio/`，檔名與音量見 `src/data/audio.ts`。

命中碎屑與倒下散架的小圖塊由 `src/render/debris.ts` 在執行時依受擊材質繪製，沒有圖檔，也沒有使用外部素材。
