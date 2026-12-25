# 天堂地監的實際規模（騎士村地監為主）

查閱日期：2026-12-23。對應工單 `.scratch/dungeon-scale/issues/01-classic-dungeon-scale.md`。

標示：**查證**＝本次讀到來源頁面（經網頁擷取工具轉述，私服資料只代表該模擬器，不代表官方原版）；**推估**＝附推法；**查不到**＝本次沒找到。

## 結論

- 騎士村地監（修練地監）是 4 層。**查證**
- 單層邊長約 70–90 格，通道寬約 4–8 格。**推估**，前者中低把握，後者低把握。
- 入口到下樓口直線約 70–84 格（**查證**座標後換算），沿路走約 80–150 格，無加速約 50–115 秒（**推估**）。
- 走一格基準 640 毫秒（模擬器，**查證**）；玩家實測約 780 毫秒（**查證**其記載）。
- 同畫面怪物數、重生時間、每層怪物總數：**查不到**。

## 「騎士村地監」是哪一張圖

- 天堂 M 路線圖頁把它列為「騎士村地監 1–4F」，圖上文字是수련 던전（修練地監），入口在銀騎士村北側。**查證** https://qooah.com/lineagem/dungeon-maps/waterlord-dungeon/
- L1J 模擬器的 mapid 25–28：台版資料表名為「騎士洞穴 1–4 樓」，其他資料庫名為 Training Dungeon 1–4F。**查證** https://raw.githubusercontent.com/tpai/docker-l1jtw-server/master/L1J-TW_3.80c/db/Taiwan/mapids.sql 、 https://l1justice.com/lineage/database/maps/
- 經典版官方社群貼文列的銀騎士村地監是村南的「沙漠地監」1–4 層，名稱與位置都和上面不同。**查證** https://lounge.plaync.com/feed/61881?country=TW&locale=zh-TW 。本文以修練地監為「騎士村地監」；若指的是沙漠地監，本次只查到樓層數。

## 樓層與怪物

| 樓層 | 怪物（某私服的地圖導覽，括號為等級） |
| --- | --- |
| 1F | 史萊姆、庫傑、妖魔鬥士 25、狼人 27、石頭高崙 28、萊肯 28、蜥蜴人 28、人形殭屍 29、骷髏 29 |
| 2F | 史萊姆、庫傑、萊肯、人形殭屍、骷髏系（槍兵、斧手、弓箭手）29、食屍鬼 31 |
| 3F | 史萊姆、庫傑、食屍鬼、黑騎士 32、食人妖精 32、地獄犬 33 |
| 4F | 3F 組合加精英黑騎士 36、食人妖精王 36 |

**查證** https://oglineage.idcpf.com/forum.php?mod=viewthread&tid=66 （另一私服名單大致相近但不完全相同： https://lineagereal.com/account/map.php?mapid=25 ）

模擬器中 25、26、27 各有自己的地表入口，只有 27↔28 有看得到的層間傳點。**查證** https://raw.githubusercontent.com/tpai/docker-l1jtw-server/master/L1J-TW_3.50c/db/Taiwan/dungeon.sql （檔案過長，只讀到前段，但 25–28 的列在可見範圍內）。

其他地監樓層數（經典版官方社群，**查證**，網址同上 lounge）：說話之島 2、古魯丁 7、龍之谷 7、奇岩 4、眠龍洞穴 3。

## 地圖座標範圍

L1J 台版 3.80c `mapids`（邊長＝end − start + 1）。**查證** https://raw.githubusercontent.com/tpai/docker-l1jtw-server/master/L1J-TW_3.80c/db/Taiwan/mapids.sql

| 地圖 | 外框格數 |
| --- | --- |
| 騎士洞穴 1F | 192×128 |
| 騎士洞穴 2F | 192×256 |
| 騎士洞穴 3F、4F | 256×192 |
| 古魯丁地監 1–3F、5–7F | 256×256 |
| 古魯丁地監 4F | 192×256 |
| 眠龍洞穴 1F／2F／3F | 192×256／128×128／192×192 |
| 龍之谷地監 1F | 256×256 |

這是座標外框（64 的倍數），含牆外空白，也可能一張圖分成幾塊，只能當上限，不是可走面積。另一份舊資料表的數值不同（例如眠龍 1F 為 128×128）：https://lin1kore.wordpress.com/map-id/

## 實際邊長與通道寬（推估）

**傳點座標**（**查證**，https://raw.githubusercontent.com/tpai/docker-l1jtw-server/master/L1J-TW_3.50c/db/Taiwan/dungeon.sql ）顯示騎士洞穴的出入口散布在約 86×74 格的範圍（x 32723–32809、y 32742–32816）。

**路線圖**（天堂 M，Inven 製圖，qooah 轉載）是近似正方形的等角迷宮，三張路線都大致由一角走到對角：
https://qooah.com/lineagem/wp-content/uploads/2017/07/i13357302380.jpg 、
https://qooah.com/lineagem/wp-content/uploads/2017/07/i13395515215.jpg 、
https://qooah.com/lineagem/wp-content/uploads/2017/07/i13331924117.jpg

推法：

1. 把圖上折線依等角投影（斜率約 0.45）還原成平面，以「八方向一步一格」計長度。起終點直線距離約等於地圖邊長的 0.95–1.1 倍。
2. 對上模擬器的直線距離 70–84 格，邊長約 **70–90 格**。這一步拿 PC 模擬器座標配手機版地圖，假設兩者同尺度，未驗證。
3. 目視圖面，一邊約可排 8–10 組「通道＋牆」，通道地面佔其中一半到三分之二多，換成格數約 **4–8 格**。誤差大。

圖上特徵：長而彎的牆、大量岔路與死路，主路線並非唯一長廊。

## 入口到下樓口

直線距離＝傳點座標的 max(|dx|, |dy|)，假設斜走一步算一格（**推估**；座標本身**查證**）。不含牆壁繞路，是下限。

| 地圖 | 起點 → 下樓傳點 | 直線格數 | 來源 |
| --- | --- | --- | --- |
| 騎士洞穴 3F→4F | (32807,32813) → (32723,32742) | 84 | https://raw.githubusercontent.com/tpai/docker-l1jtw-server/master/L1J-TW_3.50c/db/Taiwan/dungeon.sql |
| 古魯丁 1F | (32812,32724) → (32740,32807) | 83 | https://raw.githubusercontent.com/tpai/docker-l1jtw-server/master/L1J-TW_3.80c/db/Taiwan/dungeon.sql 、 https://raw.githubusercontent.com/tpai/docker-l1jtw-server/master/L1J-TW_3.50c/db/Taiwan/dungeon.sql |
| 古魯丁 2F | (32750,32798) → (32794,32728) | 70 | https://raw.githubusercontent.com/tpai/docker-l1jtw-server/master/L1J-TW_3.50c/db/Taiwan/dungeon.sql |
| 古魯丁 3F、4F | — | 37、45 | https://raw.githubusercontent.com/tpai/docker-l1jtw-server/master/L1J-TW_3.50c/db/Taiwan/dungeon.sql |
| 說話之島 1F | (32669,32802) → (32737,32877) | 75（經圖內傳點約 65） | https://raw.githubusercontent.com/tpai/docker-l1jtw-server/master/L1J-TW_3.80c/db/Taiwan/dungeon.sql |

沿路格數（**推估**）：路線圖折線長約為邊長的 1.15–1.7 倍，即約 80–150 格。這是攻略標的最短路，不含打怪與走錯路。

| 每格時間 | 80 格 | 150 格 |
| --- | --- | --- |
| 640 毫秒（模擬器基準） | 51 秒 | 96 秒 |
| 780 毫秒（玩家實測） | 62 秒 | 117 秒 |

## 移動速度

- L1J 以 `frameCount × 40 × (24 / frameRate)` 毫秒計算動作時間。**查證** https://raw.githubusercontent.com/tpai/docker-l1jtw-server/master/L1J-TW_3.50c/src/l1j/server/server/datatables/SprTable.java
- 外形 0、48、61 的走路動作（act 0）為 16 格動畫、frameRate 24，即 640 毫秒。**查證** https://raw.githubusercontent.com/tpai/docker-l1jtw-server/master/L1J-TW_3.80c/db/Taiwan/spr_action.sql 。這三個編號對應人類角色是依模擬器慣例的**推估**。
- 經典版玩家碼表實測（妖精、未變身）：18 格無加速 14 秒（約 780 毫秒）、綠水 10.5 秒（約 580）、再加二段加速類 7.8 秒（約 430）。**查證**其記載；手動計時有誤差 https://bobogameguides.com/lineage/guide/speed-test.html

## 查不到

- **同畫面怪物數**：查不到。
- **重生快慢**：查不到。L1J 的 `spawnlist.sql`（約 2 MB）有各圖數量與重生秒數欄位，但超出網頁擷取工具可讀長度，沒讀到地監的列。要補這項，需要使用者同意下載該檔後過濾。https://raw.githubusercontent.com/tpai/docker-l1jtw-server/master/L1J-TW_3.80c/db/Taiwan/spawnlist.sql
- **每層怪物總數**：查不到（同上）。
- **官方的地圖尺寸、通道寬**：查不到。
- **實測走完一層的時間**：查不到，上面是換算值。
- 巴哈姆特的修練地監百科（https://wiki2.gamer.com.tw/wiki.php?n=1512:%E4%BF%AE%E7%B7%B4%E5%9C%B0%E7%9B%A3 ）與 DCInside 的地監攻略拒絕自動讀取（403），可人工開啟補查。

## 對照 Ember

現況（出自 `.scratch/dungeon-scale/map.md`）：地城 36×40、可走 952 格（約 66%）；另兩張 40×36（992 格）、36×34（809 格）。每格約 240 毫秒。

| 比較 | 72×72 的位置 |
| --- | --- |
| 面積 | 5,184 格，是 36×40 的 3.6 倍；若可走比例同為 66%，約 3,400 格 |
| 對天堂單層邊長（推估 70–90） | 落在下緣 |
| 對模擬器外框（128–256） | 明顯較小，但外框是上限，不宜直接比 |
| 直線入口到下樓口 | 對角最遠約 71 步，對上天堂的 70–84 |
| 走路時間 | 沿路 1.15–1.7 倍邊長約 83–122 格，20–29 秒；天堂約 50–115 秒 |

也就是說，**以格數看，72×72 約等於或略小於天堂一層；以走路時間看，只有天堂的四分之一到一半左右**，因為 Ember 走速快約 2.7–3.3 倍。若要時間相當（50–115 秒），240 毫秒下最短路需約 210–480 格，得靠更大的圖或更曲折的路。以格數還是時間為準，由使用者決定。

另兩個影響體感、本次沒比到的因素：Ember 一個畫面看得到幾格，以及通道寬度。Ember 是否斜走一步算一格也未查程式，上表沿用該假設。
