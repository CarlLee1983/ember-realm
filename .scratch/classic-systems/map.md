# Map：天堂式制度結構（成長到同伴的七階段）

Label: wayfinder:map

## Destination

七個階段（成長、職業、裝備、死亡、經濟、世界、同伴與增益）的設計決策都定案，每個階段都能直接交給 `/to-spec` 寫成 spec；實作不在這張地圖裡。

## Notes

- 每個 session 先讀 `docs/adr/0004-borrow-lineage-structures-high-rate-pacing.md`、`docs/adr/0003-no-attribute-points-for-relevelling.md`、`docs/research/lineage-classic-comparison.md`、`docs/research/lineage-class-archetypes.md`。
- 只借天堂的制度結構；名稱、數值、職業設定、地圖、道具、美術一律原創。新用語寫進 `GLOSSARY.md`。
- 節奏：預設經驗與金幣約 10 倍、掉寶約 3 倍、範圍 1–50；名目上限 99 級；平衡按練功區量測。
- grilling ticket 同時呼叫 `grilling` 與 `domain-modeling`；遊戲設計題另參考專案技能 `rpg`（必要時先讀 `router`）。
- 遊戲規則與指令見 `AGENTS.md`；分層規則見 ADR 0002。
- 機制一律比對天堂（使用者 2026-12-14 交代）：grilling 預設採天堂的做法，只有在原創規則、單機或高倍率節奏和天堂衝突時才提問，不逐項確認。
- 每階段做完要試玩，後段 ticket 定案時可參考前段試玩回饋。

## Decisions so far

- [新職業與召喚物的 CC0 美術來源](issues/16-class-art-sources.md)：DCSS 足以涵蓋四職業、召喚物與新武器；只缺狀態效果圖示（暫代或自繪），不引進第二來源。
- [屬性組成：四項或六項](issues/01-attribute-set.md)：五項。力量管近戰、敏捷管遠程與迴避、體質管 HP 與防禦、智力管魔法傷害、新增的精神管 MP 與魔抗；不做魅力。
- [經驗曲線與按區平衡指標](issues/03-exp-curve-and-zone-balance.md)：兩段式曲線（指數後趨平）算到 99 級，怪物經驗固定；預設倍率下每區練等與刷目標裝備各約 1–1.5 小時，由 balance-bot 按區量測。
- [階梯式屬性獎勵的結構](issues/02-tiered-attribute-bonus.md)：門檻之上每隔幾點 +1 的斷點表取代線性公式；命中與傷害拆成近戰、遠程；HP／MP 每級成長依目前體質／精神重算，不抽亂數。
- [屬性重置道具](issues/05-attribute-reset-item.md)：商人以金幣販售、價格隨最高等級上升，不限次數；重置後依最高等級計點，用比照建角的畫面重新分配。
- [舊存檔處理](issues/06-legacy-save-handling.md)：不做遷移：存檔版本不符就拒絕，原文保留到 save.corrupt 後開新遊戲；成長系統這次發布只升一次版本。
- [技能取得方式](issues/09-skill-acquisition.md)：混合制：等級達標再用技能書一次學會；入門書在商店、中階書靠掉落、招牌書來自等級任務；建角送起手技能，降級不會失去技能。
- [職業原創名稱與世界觀](issues/07-class-names-and-lore.md)：承接灰燼主題的六個原創職業：守爐衛（原劍士）、獵燼者、焰語者、煙行者、刃舞者、執燈者；名稱只放在資料表，邏輯以英文 id 為鍵。
- [職業資料結構與建角流程](issues/08-class-data-model-and-creation.md)：職業資料表 src/data/classes.ts 決定基礎屬性、建角點數與上限、HP／MP 成長、可用武器、技能清單、起始配備；建角分名稱、職業、配點三步，建角後不能換職業。
- [戰鬥共用系統](issues/14-combat-shared-systems.md)：射程以格數計，視線另設擋視線地形；範圍分單體、直線、指定圓、自身圓；狀態效果是資料，限制怪物 AI 的行動，不存檔；隱身縮短怪物偵測距離；耗 HP 技能不會致死；怪物施法併入本題。
- [同伴實體核心](issues/15-companion-entity-core.md)：同伴是和怪物分開的實體，有 HP、四種指令、時限與名額；怪物可改打同伴，擊殺經驗歸主人；召喚物不存檔、傭兵存檔。
- [裝備強化規則](issues/17-enhancement-rules.md)：強化卷軸分武器、防具兩種：安全線內必成功，過線成功率遞減、失敗毀裝；普通卷軸商店賣、祝福卷軸深處掉落；不做詛咒卷軸；強化階存在裝備實例上。
- [掉寶分層與各區目標裝備](issues/18-loot-tiers-and-zone-targets.md)：稀有度維持四層、無保底；每區有稀有目標裝備，另有一隻首領掉史詩；道具新增最低等級；技能書與強化卷軸走同一張掉寶表。
- [PvE 聲望](issues/21-pve-reputation.md)：聲望是正負整數，只靠擊殺升降，分受敬重、平凡、惡名三級，影響死亡掉裝機率與商人價格；溫馴生物扣聲望；向祭司贖罪最多補到平凡上緣。
- [第二城鎮、傳送與等級任務](issues/23-world-town-teleport-quests.md)：城鎮改為據點（商人、倉庫、傳送師），第二據點約在 15 級處；傳送分付費傳送師和建角送的限時道具，據點要先走到才解鎖；等級任務依職業設在固定等級，獎勵專屬裝備與技能書。
- [配點規則的資料結構](issues/04-point-grant-data-shape.md)：給點規則全職業共用：30 級起每級給 1 點，另設屬性硬上限；已賺點數由最高等級推算，重置時分建角點數與升級點數兩池。
- [死亡經驗復原與區域懲罰](issues/20-death-recovery-and-zone-penalty.md)：地圖分安全、一般、危險三級，危險區經驗損失與掉裝倍率較高；經驗損失留最多 3 筆有期限的復原紀錄，可向據點祭司付金幣拿回；休閒模式也留紀錄。

## Not yet specified

- 各練功區的怪物、地圖與內容規劃（隨 99 級名目上限分段補）。
- 各階段之間的平衡回歸測試怎麼累積（balance-bot 要不要支援多職業）。
- 新系統帶來的 UI：職業選擇、配點、強化、傳送、同伴指令等視窗的配置。
- 增加屬性點的道具（對應天堂的萬能藥）：要不要做、怎麼取得、有沒有上限。
- 倍率範圍放寬到 1–50 對畫面（`src/render/overlay/rates-field.ts`）與存檔驗證的影響。
- 首領的生成與重生規則（重生間隔、可否重複挑戰、換地圖時怎麼處理）。
- 裝備欄位擴充（頭盔、手套等）：每個職業在每區都要有目標裝備可刷，取決於欄位是否擴充。
- 道具實例資料形狀：背包、裝備、倉庫、地上道具從道具 id 改成「id 加強化階」，牽動存檔版本與往返測試。
- 首領的生成與重生、怪物範圍攻擊會不會波及同伴。

## Out of scope

- PvP、交易、血盟與任何多人功能（單機，規格維持）。
