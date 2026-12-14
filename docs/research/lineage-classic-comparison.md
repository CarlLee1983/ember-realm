
# 天堂（經典版）與 Ember Realm 制度比對

取用日期：2026-12-14。本文只為比對與決策，不含任何實作建議的定案；Ember Realm 是原創作品（見 `.scratch/first-playable/spec.md` 的「Further Notes」：玩法類型可借，系統、名稱、設定不得仿製），因此天堂的部分只用自己的話描述機制並列出關鍵數值，完整數值表只放連結。

## 結論

最大的差異，由大到小：

1. **屬性結構與成長曲線**：天堂有六項屬性（力量、敏捷、體質、智力、精神、魅力），建角點數依職業從 4 到 16 不等，之後的升級給點方式官方頁面只透露「50 級以上每級有升級點數」；Ember 是四項屬性、全職業統一 12 點、每升一級 1 點到 15 級。天堂各屬性的數值獎勵是階梯式的小幅加成（次級來源），Ember 是線性公式，屬性在命中與傷害上的份量大得多。
2. **死亡有可回收的經驗損失**：天堂的死亡扣經驗並設有「復原系統」（付金幣、24 小時內、最多保留 3 筆），掉落機率另受善惡值影響；Ember 是固定扣當級所需經驗的 10%、5% 機率掉一件裝備在地上 5 分鐘，沒有付費復原，但有休閒模式。
3. **整個社交與玩家對玩家的層面**：血盟、PK／善惡值、地獄、個人商店、攻城在 Ember 全部不存在（單機，規格明列不做 PvP 與交易）。
4. **裝備經濟**：天堂有強化卷軸（失敗可能毀裝）、鑑定、封印、製作；Ember 裝備是固定數值、無強化（規格明列不做強化）。
5. **傳送與移動**：天堂有說話的卷軸、傳送術、傳送師與多個村莊；Ember 只有一個城鎮、一組場景切換點與回城卷軸。
6. **官方查不到的項目**：經驗曲線與等級上限、命中公式、各屬性的確切數值、怪物掉率與金幣量、飽食度與負重在經典版的確切規則，官方頁面都沒有公開數字，本文只能以次級來源或「查不到」標示。

## 來源說明與版本界線

- 「天堂：經典版」在台灣的官方網站是 NC 的 `lineageclassic.plaync.com/zh-tw`（頁尾標示 © NC Corporation，2026-02 開服，伺服器為 Season 制）。研究中沒有找到遊戲橘子代理該版本的證據；遊戲橘子 beanfun 另有營運原有的「天堂」。因此本文「天堂經典版」一律指 NC 官方網站上的說明；只有 `飽食度、`負重 的兩條介面說明來自遊戲橘子營運的原版天堂官方頁，會標明「原版，非經典版」。
- 一手來源是 NC 官方指南（[官方指南「角色屬性」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E8%A7%92%E8%89%B2%E5%B1%AC%E6%80%A7) 等頁，網頁標示各頁更新日，從 2026-02-07 到 2026-12-01 不等，頁尾註明「部分內容可能與遊戲內有差異」）。官方「遊戲百科」的怪物、道具資料庫是動態頁面（`/zh-tw/info/monster`、`/zh-tw/info/item`），本次沒有抓取，掉率與金幣數值因此標為「查不到」，不代表官方沒有。
- 「次級來源」是巴哈姆特經典版哈啦板與攻略百科、第三方網站的玩家整理或實測，會因改版過時，標示時附上發文日期。

## 1. 屬性與配點（建角點數、升級給點、屬性上限）

**天堂經典版**
- 建角時每個職業有固定的基礎屬性，另給可自行分配的獎勵點數：王族 8、騎士 4、妖精 7、魔法師 16、盜賊 7；所有職業的各項屬性建角時可設到 18 為止，王族、騎士、盜賊的力量例外可到 20（[官方指南「角色屬性」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E8%A7%92%E8%89%B2%E5%B1%AC%E6%80%A7)，取用 2026-12-14）。基礎屬性表在該頁，不抄錄。
- 矛盾：NC 官方 PURPLE Lounge 的屬性介紹貼文（2026-03-02）寫「只有騎士的力量可到 20」且只列四個職業，與官方指南新版不同，應是新職業盜賊上線（2026-12-02 更新）前後的版本差（[貼文](https://lounge.plaync.com/feed/60435?country=TW&locale=zh-TW)，[12/2 更新公告標題](https://lineageclassic.plaync.com/zh-tw/board/update/view?articleId=6b0f51702f6f863e479f6ceb)，取用 2026-12-14）。此外 [官方指南「角色詳細資訊」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E8%A7%92%E8%89%B2%E8%A9%B3%E7%B4%B0%E8%B3%87%E8%A8%8A)（2026-02-07 更新）仍寫四個職業。
- 升級給點：官方只在重置說明裡提到「50 級以上玩家每次升級所獲得的升級點數」會在使用回憶蠟燭時全數轉為可重分配點數；50 級以下是否、何時給點，官方頁面沒寫，**查不到**（[官方指南「角色屬性」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E8%A7%92%E8%89%B2%E5%B1%AC%E6%80%A7)，取用 2026-12-14）。
- 重置：用經典商城販售的回憶蠟燭，依角色到過的最高等級計算可分配點數（同上）。萬能藥可額外增加屬性並以可分配點數形式提供（同上）；巴哈姆特討論串標題顯示萬能藥可交易、使用限制 50 級（[次級來源，僅見標題](https://forum.gamer.com.tw/C.php?bsn=84452&snA=8205)，取用 2026-12-14）。

**Ember Realm 現況**
- 四項屬性（`src/data/character.ts:2`）；每項基礎 8、建角分配 12 點、建角後單項上限 18、每升一級 1 點（`src/data/character.ts:8-15`）。
- 建角檢查（`src/core/character.ts:59-67`）要求總和剛好 12 且基礎加分配不超過 18；之後分配點數的檢查（`src/core/character.ts:72-76`）只看不超過未分配點數，沒有上限，所以建角後的屬性可以超過 18。
- 確認即生效、核心沒有重置路徑（`src/core/character.ts:101-109`）；降級後升回已到過的等級不給點（`src/core/character.ts:129-132`，ADR 0003）。

**差異**：兩邊都是「建角分點＋之後升級給點、上限 18 是建角限制」，結構相近；天堂建角點數隨職業差距大（4 到 16）、有付費重置，Ember 全部統一且不可重置（重置會觸發 ADR 0003 的 Falsified if）。

## 2. 屬性獎勵（命中、傷害、HP／MP、回復、負重）

**天堂經典版**
- 官方只給定性描述：力量影響近距離傷害與命中並增加負重上限；敏捷影響遠距離傷害與命中並影響 AC；體質影響最大 HP、HP 自動回復速度並增加負重上限；智力影響魔法傷害與治癒量；精神影響最大 MP、MP 自動回復速度與魔法抵抗；魅力影響王族可招募的血盟人數與召喚效果（[官方指南「角色屬性」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E8%A7%92%E8%89%B2%E5%B1%AC%E6%80%A7)，取用 2026-12-14）。**官方沒有公布數值表。**
- 次級來源（巴哈姆特玩家整理，2026-05-01 編輯、經玩家實測，作者聲明部分待驗證）：力量 15 以上每隔一點給 +1 近距離傷害、命中在多數數值各 +1；敏捷要到 13 以上才有遠距離傷害與 AC 的階梯式 +1／-1；精神的回魔分 1 到 4 階；體質對 HP 成長只有「基礎／微幅／有感」三檔的描述（[巴哈姆特](https://forum.gamer.com.tw/C.php?bsn=84452&snA=5212)，取用 2026-12-14）。同串另有留言測到敏捷 26 起的規律，來源是韓服實測連結，未驗證。

**Ember Realm 現況**
- 衍生數值全是線性公式：攻擊 = 力量 + 等級、防禦 = 體質 ÷ 2 取整、命中 = 敏捷 × 2 + 等級、迴避 = 敏捷、HP 上限 = 50 + 體質 × 5 + (等級 − 1) × 10、MP 上限 = 10 + 智力 × 3 + (等級 − 1) × 3、負重上限 = 20 + 力量 × 5（`src/core/character.ts:15-23`，係數在 `src/data/character.ts:28-43`）。
- 自然回復：體質 × 0.5 回 HP、智力 × 0.5 回 MP（`src/core/character.ts:157-162`）。

**差異**：天堂是六項屬性的小幅階梯加成（次級來源）、Ember 是四項屬性的線性加成；天堂把魔力拆給精神、智力專管魔法威力，Ember 的智力只管 MP 與回魔，沒有魔法傷害；Ember 的敏捷同時管近戰命中與迴避，天堂官方說敏捷管遠距離與 AC。

## 3. 等級上限與經驗曲線

**天堂經典版**
- 官方：等級上限與經驗表**查不到**。官方只間接提到 40 級以前的成長會透過新獵場「成長之島」縮短、並調高部分獵場經驗（[開發者的一封信](https://lineageclassic.plaync.com/zh-tw/board/notice/view?articleId=6b093880aeebab965ff06a3d)，2026-11-27 發布，取用 2026-12-14）；變身表列到 60 級、官方指南出現 52 級變身（[官方指南「變身」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E8%AE%8A%E8%BA%AB)，取用 2026-12-14）。
- 次級來源（巴哈姆特玩家整理的「海音版本經驗表」，版本日期 2026-03-11，作者自己註明 3/18 官方調整 40 級以後的經驗後已不準確）：1 升 2 需 3 經驗，10 升 11 約 4,400，20 升 21 約 226,000，30 升 31 約 427 萬；40 級之後每級需求只緩慢增加（約 3,500 萬起）；作者依拆包資料推測上限為 70 級，**未經官方證實**（[巴哈姆特](https://forum.gamer.com.tw/C.php?bsn=84452&snA=6106)，取用 2026-12-14）。

**Ember Realm 現況**
- 等級上限 15，由經驗曲線長度決定（`src/core/character.ts:112`）；曲線 14 段、從 250 到 23,860，約每級前一級的 1.4 倍，1 到 15 級總需求 80,085（`src/data/character.ts:25`，總和為本文計算）。達上限後經驗歸零不累積（`src/core/character.ts:144-148`）。
- 怪物經驗是固定值，不看等級差：甲蟲 6 到石像 342（`src/data/monsters.ts:47,71,95,121,148,174`），經核心乘經驗倍率（`src/core/fight.ts:33`、`src/core/rates.ts:28`）。

**差異**：Ember 是短弧線（約 1.5 小時到頂），天堂是長線（次級資料中同一份表早期級距極小、30 多級起進入千萬級）；官方沒有公開等級上限，不能下結論。

## 4. 職業

**天堂經典版**
- 官方指南現列五個職業：王族（唯一能創立血盟）、騎士（HP 最多、操作簡單，常見新手選擇）、妖精、魔法師、盜賊（2026-12-02 更新新增，高攻速、連擊與輔助技能）（[官方指南「新手指南」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E6%96%B0%E6%89%8B%E6%8C%87%E5%8D%97)、[官方指南「騎士」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E9%A8%8E%E5%A3%AB)、[官方指南「盜賊」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E7%9B%9C%E8%B3%8A)、[12/2 更新公告標題](https://lineageclassic.plaync.com/zh-tw/board/update/view?articleId=6b0f51702f6f863e479f6ceb)，取用 2026-12-14）。
- 騎士 50 級才學得專屬技術；各職業在 15、30、45、50 級各有等級任務，獎勵多為裝備與技能書（[官方指南「騎士」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E9%A8%8E%E5%A3%AB)、[官方指南「等級任務」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E7%AD%89%E7%B4%9A%E4%BB%BB%E5%8B%99)，取用 2026-12-14）。

**Ember Realm 現況**
- 只有劍士一個職業（GLOSSARY.md「角色」）；3 個主動技能一級就能用、沒有學習系統：烈焰重擊、戰意燃燒、灰燼護體（`src/data/skills.ts:29-51`）；規格明列不做劍士以外職業與任務（`.scratch/first-playable/spec.md:168-174` 的 Out of Scope）。

**差異**：天堂以職業分流並用等級任務與技能書當成長節點；Ember 單一職業、技能無門檻。

## 5. 戰鬥與命中公式

**天堂經典版**
- 官方只確認方向，沒有公式：防具提供 AC，AC 越低被物理攻擊命中的機率越低（[官方指南「防具」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E9%98%B2%E5%85%B7)）；武器傷害分「小型怪／大型怪」兩個數值，並有追加傷害、武器命中、對不死族追加傷害等屬性；特定怪物攻擊會讓武器受損、傷害降低（[官方指南「武器」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E6%AD%A6%E5%99%A8)，取用 2026-12-14）。
- 次級來源：巴哈姆特討論串中有玩家直說「命中這邊真的無法測，沒有個標準，韓國那邊也沒人測出來」（[巴哈姆特](https://forum.gamer.com.tw/C.php?bsn=84452&snA=5212)，取用 2026-12-14）。**命中公式查不到**；某些網站有公式但未附來源，本文不取用。
- 負重會影響攻擊成功（見 `負重，次級來源，原版）。

**Ember Realm 現況**
- 命中率 = 0.7 + (命中 − 迴避) × 0.01，夾在 0.05 到 0.95（`src/core/combat.ts:13-16`，係數 `src/data/combat.ts:2-11`）；傷害 = 攻擊 − 防禦 + ±2 亂數，最少 1（`src/core/combat.ts:22-28`）；玩家普攻間隔固定 1000 毫秒（`src/data/character.ts:17`）。
- 技能：烈焰重擊傷害 ×1.8、命中 +15、消耗 8 MP、冷卻 6 秒（`src/data/skills.ts:30-36`）。

**差異**：Ember 是公開、可預期的「命中率加傷害相減」；天堂的防禦走命中機率（AC）、傷害有大小怪分型，官方未公開公式。

## 6. 死亡懲罰

**天堂經典版**
- 被怪物或其他角色擊殺時會損失經驗值；10 級以下不損失經驗（[官方指南「復原系統」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E5%BE%A9%E5%8E%9F%E7%B3%BB%E7%B5%B1)，取用 2026-12-14）。
- 區域差異：安全區（Safety Zone）無懲罰；一般區（Normal Zone）有懲罰；戰鬥區與攻城區被怪物殺有懲罰、被玩家殺則無（[官方指南「復原系統」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E5%BE%A9%E5%8E%9F%E7%B3%BB%E7%B5%B1)、[官方指南「PvP系統」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=PvP%E7%B3%BB%E7%B5%B1)，取用 2026-12-14）。
- 復原系統：到亞丁教堂的恢復女神付金幣復原損失的經驗，等級越高費用越高；每個角色最多保留 3 筆紀錄、每筆 24 小時後刪除（[官方指南「復原系統」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E5%BE%A9%E5%8E%9F%E7%B3%BB%E7%B5%B1)，取用 2026-12-14）。
- 道具與魔法的損失機率受善惡值影響：正義越高越不易掉、邪惡越高越易掉，滿邪惡死亡時背包道具會受損（[官方指南「性向值」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E6%80%A7%E5%90%91%E5%80%BC)，取用 2026-12-14）。
- 經驗損失的百分比，官方指南**查不到**。

**Ember Realm 現況**
- 扣「目前等級升下一級所需經驗」的 10%，不夠就降級，屬性與未分配點數不動；5% 機率讓一件身上裝備掉在死亡格、停留 300 秒（`src/data/death.ts:2-9`、`src/core/death.ts:59-67`，掉落抽選 `src/core/death.ts:40-53`）。死後回城鎮重生、HP／MP 補滿（`src/core/travel.ts:47-66`）。
- 休閒模式：只扣到該級起點、不降級、不掉裝備（`src/core/death.ts:60-65`）。

**差異**：天堂的損失由區域、善惡值決定，且經驗可付費挽回；Ember 是無區域差異的固定比例，挽回只能回死亡地點撿裝備。

## 7. 負重

**天堂經典版**
- 官方：力量與體質會增加道具最大持有重量（[官方指南「角色屬性」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E8%A7%92%E8%89%B2%E5%B1%AC%E6%80%A7)）；負重程度達 100 時無法從倉庫領取道具（[官方指南「倉庫」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E5%80%89%E5%BA%AB)，取用 2026-12-14）。**經典版的停止回復與無法攻擊門檻，官方指南查不到。**
- 原版（遊戲橘子營運的天堂，非經典版）官方介面說明：負重高於 50% 無法自動回復體力，高於 82% 無法攻擊與使用魔法（[遊戲橘子 天堂：操作介面](https://tw.beanfun.com/lineage/story5_4.aspx)，取用 2026-12-14）。
- 次級來源（巴哈姆特攻略百科，未標版本）：超過 48% 停止回復、超過 82% 不能攻擊或施法，另有隨負重增加的攻擊成功扣減；體質頁寫負重 = ((力量 + 體質) ÷ 2) × 150（[負重](https://wiki2.gamer.com.tw/wiki.php?n=1512%3A%E8%B2%A0%E9%87%8D)、[體質](https://wiki2.gamer.com.tw/wiki.php?n=1512%3A%E9%AB%94%E8%B3%AA)，取用 2026-12-14）。是否適用經典版**未證實**。

**Ember Realm 現況**
- 負重上限 = 20 + 力量 × 5（`src/core/character.ts:22`）；超過 50% 為 heavy（停止自然回復）、達 100% 為 full（拒絕撿取），買入與從倉庫取出同樣不得超過上限（`src/core/encumbrance.ts:6-15`、`src/data/character.ts:46-48`、`src/core/tick.ts:41-45`、`src/core/shop.ts:30`、`src/core/storage.ts:32`）。穿在身上的裝備計入重量（`src/core/inventory.ts:151-154`）。

**差異**：Ember 的 50% 回復門檻與原版介面說明一致、但沒有「82% 不能攻擊」那一階；Ember 的負重只由力量決定，天堂由力量與體質共同決定。

## 8. 飽食度

**天堂經典版**：官方指南**查不到**。僅原版（遊戲橘子）介面說明：飽食度低於 17% 時不會自動回復體力和魔力（[遊戲橘子 天堂：操作介面](https://tw.beanfun.com/lineage/story5_4.aspx)，取用 2026-12-14）。

**Ember Realm 現況**：不存在（於 `src` 內檢索 hunger、飽食 相關詞沒有命中）。

**差異**：天堂把「吃東西」當自然回復的前提；Ember 沒有這個壓力，回城補給只靠藥水與賣貨。

## 9. 自然回復

**天堂經典版**
- 官方：體質影響 HP 自動回復速度、精神影響 MP 自動回復速度（[官方指南「角色屬性」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E8%A7%92%E8%89%B2%E5%B1%AC%E6%80%A7)）；妖精森林村的「迷幻森林之母」作為旅館，附近 HP／MP 會快速恢復（[官方指南「村莊介紹」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E6%9D%91%E8%8E%8A%E4%BB%8B%E7%B4%B9)，取用 2026-12-14）。官方沒有公布回復週期與數值。
- 次級來源（第三方工具站 siolineage.cc，站方未標來源與版本，視為未驗證）：站立 HP 約 3 秒一次、MP 約 16 秒一次，行走減半，戰鬥中再減半（[siolineage 數值參考](https://siolineage.cc/wiki/stats/)，取用 2026-12-14）。

**Ember Realm 現況**
- 脫離戰鬥（出手後）5 秒才開始，之後每秒一次；HP 回 體質 × 0.5、MP 回 智力 × 0.5；安全區為 3 倍；負重非 normal 時停止（`src/data/combat.ts:14-21`、`src/core/character.ts:157-162`、`src/core/tick.ts:41-45`、`src/core/fight.ts:15-17`）。

**差異**：兩邊都以戰鬥與負重限制自然回復；天堂還受移動狀態、場所（旅館）與飽食度影響。

## 10. 道具強化

**天堂經典版**
- 用專用卷軸強化武器與防具：成功 +1，祝福的卷軸成功 +1 到 +3，詛咒的卷軸 -1；失敗時依強化階段維持或毀壞；背包可查看強化機率（[官方指南「道具」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E9%81%93%E5%85%B7)，取用 2026-12-14）。武器可安全強化到 +6（骨頭材質每次都有失敗率）；防具每 +1 讓 AC 再低 1（[官方指南「武器」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E6%AD%A6%E5%99%A8)、[官方指南「防具」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E9%98%B2%E5%85%B7)，取用 2026-12-14）。
- 另有道具封印（防盜號）、鑑定、祝福／詛咒、修理、製作、精煉（[官方指南「道具」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E9%81%93%E5%85%B7)，取用 2026-12-14）。

**Ember Realm 現況**
- 道具是固定數值、無隨機詞綴與強化（GLOSSARY.md「稀有度」；`src/data/items.ts:12` 只有 attack、defense、hit、dodge 四種加成；規格不做強化，`.scratch/first-playable/spec.md:171`）。稀有度分普通、優良、稀有、史詩（`src/data/items.ts:8-9`）。

**差異**：天堂的裝備成長大半來自強化與風險；Ember 全部來自掉落與購買。

## 11. 掉寶與金幣

**天堂經典版**
- 官方指南沒有掉率或金幣數值；怪物掉落資料在動態的「遊戲百科／怪物」，本次未抓取，**查不到**。
- 官方佐證的機制：技能書與裝備取得難度是玩家議題，開發團隊表示會從特里亞起逐步提高衝擊之暈、三重矢等主要技能的掉落率（[開發者的一封信](https://lineageclassic.plaync.com/zh-tw/board/notice/view?articleId=6b093880aeebab965ff06a3d)，取用 2026-12-14）。
- 次級來源，僅見討論串標題、未讀內文：「為了控制幣值 即日起關閉NPC販售功能 不能賣東西給NPC了」（[巴哈姆特](https://forum.gamer.com.tw/C.php?bsn=84452&snA=6333)，取用 2026-12-14），無法確認是否官方措施或是否仍有效。

**Ember Realm 現況**
- 每種怪各有掉寶表，條目是固定道具與機率，金幣是獨立抽選；掉寶倍率乘在機率並封頂 1、金幣倍率乘在數量（`src/core/loot.ts:44-58`、`src/data/loot.ts:15-20`）。地上道具停留 60 秒（`src/data/loot.ts:22-23`）。怪物資料與掉率見 `src/data/monsters.ts:38-190`，例如石像金幣 35 到 70、必掉。
- 倍率預設經驗 5、金幣 5、掉寶 3，可調 1 到 20（`src/data/rates.ts:2-10`）。

**差異**：Ember 有可調倍率（單機設計）；天堂官方掉率不公開於本次抓取的頁面。

## 12. PK／善惡值

**天堂經典版**
- 性向值（善惡）範圍 -32768 到 32767，新角色從 0 開始；501 以上為正義（藍名）、0 到 500 中立、負數為邪惡（紅名，部分商店不能用）；PK 或殺正義 NPC 下降，狩獵怪物小幅上升；頁面寫「擊殺正義或中立性向玩家時，邪惡數值將變為 30,000」，正負號原文未標（[官方指南「性向值」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E6%80%A7%E5%90%91%E5%80%BC)，取用 2026-12-14）。
- PvP：安全區不可攻擊；一般區殺非邪惡玩家使 PK 計數 +1；被攻擊的中立／正義玩家反擊屬正當防衛約 30 秒（[官方指南「PvP系統」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=PvP%E7%B3%BB%E7%B5%B1)，取用 2026-12-14）。
- 地獄：PK 累積達 100 次會被召喚到地獄，停留 5 到 30 分鐘依次數而定；官方頁面載明目前地獄「無限期關閉」，PK 計數不累積（[官方指南「地獄」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E5%9C%B0%E7%8D%84)，頁面更新 2026-10-13，取用 2026-12-14）。
- 贖罪：到亞丁教堂用經典商城販售的贖罪聖書，每本增加正義 3,000，或對贖罪神女減少 1 次 PK 與正義 500（[官方指南「贖罪系統」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E8%B4%96%E7%BD%AA%E7%B3%BB%E7%B5%B1)，取用 2026-12-14）。

**Ember Realm 現況**：不存在（單機；規格不做 PvP，`.scratch/first-playable/spec.md:174`）。

**差異**：這一整層社會懲罰機制在 Ember 沒有對應；最接近的是死亡懲罰與安全區。

## 13. 血盟

**天堂經典版**
- 只有 5 級以上的王族能創立，費用 1,000 金幣；成員上限依盟主 CHA：50 級以下 CHA × 2、50 級以上 CHA × 3；階級分盟主、副盟主、守護騎士、精銳、一般、修練六級；有血盟倉庫（最多 200 件、一般階級以上可用）、血盟聊天、小屋與攻城（[官方指南「血盟」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E8%A1%80%E7%9B%9F)、[官方指南「倉庫」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E5%80%89%E5%BA%AB)，取用 2026-12-14）。

**Ember Realm 現況**：不存在（單機）。

**差異**：血盟是天堂的多人核心，Ember 無對應。

## 14. 倉庫與商店

**天堂經典版**
- 個人倉庫：同帳號、同伺服器的角色共用，最多 100 格；每次領取道具在所有村莊統一收 30 金幣；金幣一次可存 5 億、單格最多 15 億；負重 100 時不能領取；血盟倉庫 200 件、妖精族倉庫 100 件（[官方指南「倉庫」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E5%80%89%E5%BA%AB)，取用 2026-12-14）。
- 商店：各村莊有武器商店、雜貨商店、倉庫管理員、傳送師；價格適用所屬城堡的稅率；邪惡性向無法使用部分商店（[官方指南「村莊介紹」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E6%9D%91%E8%8E%8A%E4%BB%8B%E7%B4%B9)、[官方指南「性向值」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E6%80%A7%E5%90%91%E5%80%BC)，取用 2026-12-14）。
- 個人商店：只能在村莊開設，一次最多 8 種道具、單價上限 1,000 萬金幣；30 級以上可用買賣頻道（[官方指南「個人商店」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E5%80%8B%E4%BA%BA%E5%95%86%E5%BA%97)，取用 2026-12-14）。NPC 收購價比率，官方**查不到**。

**Ember Realm 現況**
- 一個商人、一個倉庫管理員、一個守衛（`src/data/town-map.ts:36-54`）；商人價目 7 項（`src/data/town-map.ts:42-50`）；賣出價 = 基準價 × 0.5 捨去（`src/core/shop.ts:18-20`、`src/data/shop.ts:2-5`）。
- 倉庫不計負重、存入沒有格數限制與手續費，取出受負重上限約束（`src/core/storage.ts:6-34`）；背包也只見負重上限、沒有格數上限（於 `src/core/inventory.ts`、`src/core/storage.ts` 檢索，未發現格數欄位）。

**差異**：天堂有領取手續費、格數上限與玩家商店三種金幣與空間的回收機制；Ember 只有負重上限與買價賣價差。

## 15. 回城與傳送

**天堂經典版**
- 說話的卷軸：建角送的限時道具，無使用次數限制，可立即移動到指定場所，期限到就刪除（[官方指南「新手指南」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E6%96%B0%E6%89%8B%E6%8C%87%E5%8D%97)，取用 2026-12-14）；另有傳送術（一般魔法 1 階，可寫成魔法卷軸）、各村莊的傳送師（[官方指南「魔法卷軸」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E9%AD%94%E6%B3%95%E5%8D%B7%E8%BB%B8)、[官方指南「村莊介紹」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E6%9D%91%E8%8E%8A%E4%BB%8B%E7%B4%B9)，取用 2026-12-14）。官方地獄頁提到隨機傳送、返回、血盟返回、網咖返回等移動方式（[官方指南「地獄」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E5%9C%B0%E7%8D%84)），**返回卷軸的價格與施放規則官方指南查不到**。
- 各村莊是附近獵場的「返回據點」（[官方指南「村莊介紹」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E6%9D%91%E8%8E%8A%E4%BB%8B%E7%B4%B9)，取用 2026-12-14）。

**Ember Realm 現況**
- 回城卷軸一張 60 金幣，立即回城鎮並發出存檔事件（`src/data/items.ts:61`、`src/core/travel.ts:33-41,68-72`）；死亡也回城（`src/core/travel.ts:47-66`）。世界只有三張地圖，城鎮南門到野外、野外到地城各一組場景切換點（`src/data/town-map.ts:33-34`）。

**差異**：天堂是多村莊網狀移動加免費或付費傳送；Ember 單一返回點、單向前進。

## 16. 變身

**天堂經典版**
- 透過變形卷軸、變形控制戒指等變成怪物外型，攻擊與移動速度會比平常快；變身效率由「變身等級」而非角色等級決定（1、10、15、30 到 60 級共多個階段）；外觀可獨立變更，持續時間結束或手動解除（[官方指南「變身」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E8%AE%8A%E8%BA%AB)，取用 2026-12-14）。

**Ember Realm 現況**：不存在。最接近的是限時增益技能：戰意燃燒攻擊 +30%、持續 20 秒（`src/data/skills.ts:37-43`）。

**差異**：天堂的變身是主要的速度與成長手段，Ember 沒有對應系統。

## 17. 操作與快捷欄

**天堂經典版**
- 滑鼠左鍵移動；游標移到怪物上點擊開始攻擊，按住拖曳到目標上可連續攻擊；快捷鍵 F5 到 F12 與 Ctrl+1 到 7 使用道具或魔法，Tab 開背包（[官方指南「角色詳細資訊」](https://lineageclassic.plaync.com/zh-tw/guidebook/view?title=%E8%A7%92%E8%89%B2%E8%A9%B3%E7%B4%B0%E8%B3%87%E8%A8%8A)，取用 2026-12-14）。

**Ember Realm 現況**
- 點怪追打持續普攻、點地面中斷改移動；快捷欄 8 格、數字鍵 1 到 8（`src/data/hotbar.ts:2`、`src/data/starter-kit.ts:17-26`）；背包 I、角色 C、技能 K（AGENTS.md「存檔」節）。

**差異**：操作模型很接近（這正是規格借用的「玩法類型」），快捷欄格數不同。

## 待決：可借結構的候選

以下只列候選，未做決定；每項都要先過 Ember 的原創規則（只借結構，不借名稱與數值），且部分與規格的 Out of Scope 或 ADR 0003 相衝。

- 死亡經驗的付費復原（限時、限筆數）取代或補充「掉裝備」。
- 區域決定死亡懲罰（安全區、一般區、戰鬥區式分級），對照現有的 `safeZone`。
- 負重多階段影響（例如不只停止回復，再往上影響攻擊）。
- 倉庫領取手續費或格數上限，作為金幣回收機制。
- 屬性獎勵改成階梯式門檻加成，取代線性公式。
- 等級節點任務（類似 15、30、45、50 級的裝備獎勵任務）；需先改規格的 Out of Scope。
- 免費但限時的傳送道具與多據點網路；需先有第二個城鎮與地圖。
- 屬性重置道具（用金幣或稀有材料）；會讓 ADR 0003 的 Falsified if 成立，需同時處理該 ADR。
- 裝備強化與失敗風險；需先改規格的 Out of Scope。
- 善惡值改為 PvE 聲望（殺特定怪物升降、影響商店或死亡損失）。
- 限時變身式增益，與現有三個技能的分工。
- 飽食度作為自然回復的前提。
- 受雇傭兵（對照官方的蜥蜴人獵人）作為單機版的「同伴」，血盟層面本身不適用。
- 經典版 40 級以後曲線趨平的設計，對照 Ember 目前每級 1.4 倍的固定倍率。

## 未解與限制

- 官方查不到：等級上限與經驗表、命中公式、各屬性數值表、升級給點（50 級以下）、經驗損失百分比、怪物掉率與金幣量、NPC 收購價、返回卷軸規則、飽食度與負重在經典版的規則。其中掉率與金幣量可能在官方動態資料庫（遊戲百科）裡，待補。
- 僅次級來源：屬性階梯數值（巴哈姆特 2026-05）、經驗表（巴哈姆特 2026-03，已過時）、回復週期（siolineage）、負重 48%／82% 與公式（巴哈姆特攻略百科，未標版本）、萬能藥與 NPC 販售關閉（僅標題）。
- 版本界線：遊戲橘子營運的原版天堂只被用於飽食度、負重兩條，且標明非經典版。
