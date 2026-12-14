# 四職業、召喚物、新武器與狀態效果的 CC0 美術來源

取得日期：2026-12-14。對應 ticket：`.scratch/classic-systems/issues/16-class-art-sources.md`。

## 結論

現行的 Dungeon Crawl Stone Soup（下稱 DCSS）32×32 封包，除了「狀態效果圖示」之外，幾乎全部涵蓋：弓、弩、投石索、法杖、短刀、盾、法術與召喚圖示、召喚物怪物圖都有現成檔案，四職業的角色圖可以用 `player/` 圖層疊出來（弓、法杖、匕首、各種盾與重甲圖層都在）。缺的只有兩件：(1) 沒有獨立的狀態效果圖示（毒、燃燒、暈眩這類），要用 `gui/spells/enchantment/` 的法術圖示或 `effect/` 的特效圖暫代，或自己畫；(2) 沒有「雙刀」單一圖示，只能用兩把短刀圖層或圖示並排。因此**不需要引進第二個美術來源**；其他 CC0 來源的尺寸（16×16）與畫風都和 DCSS 搭不上，混用會破壞一致性，只列為備案。

## 一、DCSS 現況

- 授權與取得方式見 `docs/assets.md`「美術」一節：封包 `Dungeon Crawl Stone Soup Full.zip`，隨附 `LICENSE.txt`（開頭為 "No Copyright"，CC0 全文）與 `README.txt`（美術團隊 2010 年簽署放棄著作權，歸 CC0）。來源頁 https://opengameart.org/content/dungeon-crawl-32x32-tiles 、封包下載 https://opengameart.org/sites/default/files/Dungeon%20Crawl%20Stone%20Soup%20Full.zip 、README 另列 https://github.com/crawl/tiles/tree/master/releases 。（2026-12-14 取得；OpenGameArt 補充包頁當日 WebFetch 回 403，未能重新確認，授權以封包內 LICENSE.txt 為準。）
- 尺寸：我重新解壓縮封包，用 Pillow 掃過全部 PNG，6029 張全是 32×32，沒有例外。與 `src/data/art.ts` 的 `artSizes.sprite`（32×32，腳底約第 28 列）一致。
- 目前專案用到的只是一小部分：`tools/build-art.py` 的 `COPIES` 原封複製怪物、道具、技能圖示，角色由 `player/` 圖層疊成；已用到 `short_sword_1_new`、`dagger_new`、`long_sword_1_new`、`battle_axe_1`、`war_hammer`、數種躯幹護甲、三種藥水、三個法術圖示（`flame_tongue_new`、`berserker_rage_new`、`stoneskin_new`）。
- 下表的檔名都是封包內相對於 `Dungeon Crawl Stone Soup Full/` 的路徑，我逐一 `ls` 確認存在。

## 二、逐項對照：DCSS 有／沒有

### 角色圖（四職業）

DCSS 的角色是圖層（`player/base`、`body`、`legs`、`boots`、`head`、`cloak`、`hair`、`hand_right`、`hand_left`），現行 `build-art.py` 已用同一做法疊出玩家與 NPC，四職業照做即可。

| 職業 | 有／沒有 | 可用圖層（檔名） |
| --- | --- | --- |
| 重裝近戰 | 有 | 身體 `body/half_plate.png`、`half_plate_2.png`、`bplate_metal_1.png`、`banded.png`、`crystal_plate.png`；頭 `head/helm_plume.png`（現行守衛已用）；右手 `hand_right/great_sword.png`、`great_axe.png`、`war_axe_new.png`、`great_mace.png`、`hammer_new.png`；左手大盾 `hand_left/lshield_gold.png`、`lshield_green.png`、`shield_large_dd_dk.png`、`shield_kite_1.png` |
| 遠程射手 | 有 | 右手 `hand_right/bow.png`、`bow_2.png`、`bow_3.png`、`great_bow.png`、`crossbow.png`、`sling.png`、`hand_crossbow.png`；身體 `body/leather_armor.png`、`jacket_2.png`；頭 `head/hood_green.png` 等十餘種兜帽 |
| 法術 | 有 | 頭 `head/wizard_blue.png`、`wizard_purple.png`、`wizard_red.png` 等十種法師帽；右手 `hand_right/staff_mage.png`、`staff_mage_2.png`、`staff_fancy.png`、`staff_ruby.png`、`staff_skull.png`、`rod_blue_new.png`；左手 `hand_left/misc/book_blue.png` 等法術書 14 種；身體 `body/coat_black.png`、`dress_white.png` |
| 刺客 | 有 | 右手 `hand_right/dagger_new.png`、`dagger_slant_new.png`、`knife.png`、`rapier.png`、`sabre.png`、`enchantress_dagger.png`；左手 `hand_left/misc/dagger_new.png`、`short_sword_slant_new.png`、`rapier_2.png`、`sabre.png`；頭 `head/hood_black_2.png`；身體 `body/leather_2.png`、`coat_black.png` |

### 新武器類型（道具圖示）

| 武器 | 有／沒有 | 檔名（`item/` 下） |
| --- | --- | --- |
| 弓 | 有 | `weapon/ranged/shortbow_1.png`～`shortbow_3.png`、`longbow.png`、`longbow_1.png`～`longbow_3.png`、`bow_1.png`、`bow_2.png` |
| 弩、投石索 | 有 | `weapon/ranged/crossbow_1.png`、`crossbow_2.png`、`arbalest_1.png`～`arbalest_3.png`、`hand_crossbow.png`、`sling_1.png`、`sling_2.png`、`greatsling.png` |
| 箭矢、投射物 | 有 | 道具 `weapon/ranged/elven_arrow.png`、`orcish_arrow.png`、`silver_arrow.png`、`sling_bullet_1_new.png`、`tomahawk_1.png`、`throwing_net.png`；飛行特效 `effect/arrow_0.png`～`arrow_7.png`、`crossbow_bolt_0.png`～`7`、`javelin_*`、`magic_bolt_1.png`～`8`、`magic_dart_0.png`～`5`（8 方向，適合做射擊動畫）|
| 法杖 | 有 | `staff/staff_0.png`～`staff_9.png`、`rod/rod_0_new.png`～`rod_9_new.png`、`rod/rod_forked.png`、`weapon/quarterstaff_new.png`、`wand/wand_brass.png`、`wand_copper.png`、`wand_silver.png` |
| 雙刀 | 部分 | 沒有「兩把刀」的單一圖示。單把有：`weapon/dagger_new.png`、`elven_dagger.png`、`orcish_dagger.png`、`knife.png`、`quickblade.png`、`rapier_1.png`～`rapier_3.png`、`short_sword_1_new.png` 等。雙持角色圖用 `hand_right` 與 `hand_left/misc` 各疊一把即可；道具圖示要用兩把並排或只用單把 |
| 盾 | 有 | `armor/shields/` 共 30 張：`buckler_1_new.png`～`buckler_3_new.png`、`large_shield_1_new.png`～`large_shield_3_new.png`、`shield_1.png`、`shield_2_kite.png`、`shield_3_round.png`、`shield_of_reflection.png` 等 |

### 召喚物（怪物圖，`monster/` 下）

| 類型 | 有／沒有 | 檔名 |
| --- | --- | --- |
| 魔法武器 | 有 | `nonliving/spectral_axe.png`、`spectral_mace.png`、`spectral_spear.png`、`spectral_staff.png`、`spectral_whip.png`、`spectral_lbl.png`、`spectral_sbl.png` |
| 靈體 | 有 | `undead/spectral_warrior.png`、`undead/spectrals/spectral_small.png`、`spectral_large.png`、`spectral_quadruped_small_new.png`、`spectral_snake_new.png`、`undead/phantasmal_warrior.png` |
| 骷髏、殭屍 | 有 | `undead/skeletons/skeleton_humanoid_small_new.png`、`skeleton_humanoid_large_new.png`、`skeleton_quadruped_small.png`、`undead/skeletal_warrior_new.png`，另有 `undead/zombies/`、`undead/simulacra/` 兩個子目錄 |
| 惡魔、小鬼 | 有 | `demons/imp.png`（現行已用）、`white_imp.png`、`iron_imp_new.png`、`shadow_imp_new.png`、`quasit_new.png`、`ufetubus.png`、`lemure.png` |
| 元素 | 有 | `nonliving/fire_elemental_new.png`、`water_elemental_new.png`、`air_elemental_new.png`、`earth_elemental.png`、`iron_elemental.png`、`orb_of_fire_new.png`、`orb_of_ice.png`、`ball_lightning.png`、`battlesphere.png` |
| 魔像、野獸 | 有 | `nonliving/stone_golem.png`（現行已用）、`guardian_golem.png`、`wood_golem.png`；`animals/jackal_new.png`、`hound.png`、`hell_hound_new.png`、`snake.png`、`spider.png`、`bat.png`、`raven.png` |

### 法術與召喚技能圖示（`gui/spells/` 下，32×32）

- 召喚：`summoning/call_imp_new.png`、`call_canine_familiar_new.png`、`summon_small_mammal.png`、`summon_scorpions_new.png`、`summon_ice_beast_new.png`、`summon_elemental.png`、`summon_guardian_golem.png`、`summon_shadow_creatures_new.png`、`spellforged_servitor.png`、`recall_new.png`；亡靈 `necromancy/animate_skeleton_new.png`、`animate_dead_new.png`、`simulacrum_new.png`。
- 攻擊：`conjuration/magic_dart.png`、`force_lance.png`、`searing_ray.png`；`fire/fireball_new.png`、`bolt_of_fire_new.png`；`ice/freeze_new.png`、`throw_icicle_new.png`；`air/lightning_bolt_new.png`；`earth/stone_arrow_new.png`；`poison/poison_arrow_new.png`、`venom_bolt_new.png`。
- 刺客、遠程相關：`translocation/blink.png`、`phase_shift_new.png`；`poison/poison_brand.png`、`poison_ammunition.png`、`sting_new.png`；`enchantment/invisibility_new.png`、`sure_blade_new.png`、`song_of_slaying.png`、`spectral_weapon.png`。
- 技能分類圖示（`gui/skills/`）：`bows.png`、`crossbows.png`、`slings.png`、`short_blades.png`、`staves.png`、`shields.png`、`stabbing.png`、`spellcasting.png`、`summonings.png`、`throwing.png` 等，可直接當職業技能分頁圖示。

### 狀態效果圖示

結論：**DCSS 封包沒有獨立的狀態效果圖示**。我 `find` 封包內名稱含 `status`、`icon` 的路徑，只找到無關的 `gui/invocations/kiku_necronomicon.png`；`gui/` 只有 abilities、commands、invocations、skills、spells、startup、tabs 七類。能暫代的圖：

| 狀態 | 暫代檔名 | 說明 |
| --- | --- | --- |
| 緩速／加速 | `gui/spells/enchantment/slow_new.png`、`haste_new.png` | 法術圖示，語意貼近 |
| 混亂、恐懼、石化 | `enchantment/confuse_new.png`、`cause_fear_new.png`、`petrify.png` | 同上 |
| 隱形、狂暴、護盾 | `enchantment/invisibility_new.png`、`berserker_rage_new.png`（現行已用）、`earth/stoneskin_new.png` | 同上 |
| 中毒 | `poison/sting_new.png`、`effect/cloud_poison_0.png`～`2` | 圖示或毒雲特效 |
| 燃燒 | `player/enchantment/sticky_flame.png`、`fire/sticky_flame_new.png` | 前者是疊在角色身上的圖層 |
| 沉默、結界、纏網 | `effect/silenced.png`、`effect/sanctuary.png`、`effect/net_trap.png` | 特效圖 |
| 流血、暈眩、凍結 | 沒有專屬圖 | 可用 `effect/frost_0.png`、`frost_1.png`、`misc/blood` 等意象近似，或自繪 |

這些都不是「狀態圖示」本來的用途，圖示內容（法術書上的圖案）與狀態語意可能對不上，定案前要逐張看過。

## 三、其他 CC0 來源（備案）

DCSS 已足夠，以下只在日後需要補 DCSS 沒有的圖時參考。共通結論：都是 16×16，與 DCSS 的 32×32 搭不上。

| 來源 | 授權（確認方式） | 尺寸 | 內容與適配 |
| --- | --- | --- | --- |
| Kenney Tiny Dungeon，https://kenney.nl/assets/tiny-dungeon | 頁面標示 "CC0 License"，連到 CC0 1.0 deed；預覽圖浮水印也寫 CC0 1.0（2026-12-14） | 16×16，130 項 | 預覽圖可見小型角色、劍、斧、盾、藥水；是否含弓、法杖我只看了預覽，未下載確認。畫風是粗輪廓、少色，與 DCSS 的細緻寫實差異大 |
| Kenney Roguelike Characters，https://kenney.nl/assets/roguelike-characters | 頁面標示 "CC0 License"；預覽圖寫 Public Domain（2026-12-14） | 頁面未標尺寸（預覽圖為 16 級像素，未驗證） | 450 項，預覽圖顯示圖層式紙娃娃（身體、衣物、髮型、武器、盾分開），概念與 DCSS `player/` 相同；有大量武器與盾，是否含弓與法杖未逐一確認 |
| Kenney Roguelike/RPG pack，https://kenney.nl/assets/roguelike-rpg-pack | "CC0 License"（2026-12-14） | 16×16，1,700 項 | 以城鎮地塊、家具為主，不是職業素材 |
| Kenney 1-Bit Pack，https://kenney.nl/assets/1-bit-pack | "CC0 License"（2026-12-14） | 16×16，1,078 項 | 單色風，預覽圖含大量武器、法術、狀態類符號；風格與 DCSS 完全不同，只適合當獨立的 UI 圖示集 |
| 0x72 DungeonTileset II，https://0x72.itch.io/dungeontileset-ii | itch 頁標示 "Creative Commons Zero v1.0 Universal"（程式碼另標 MIT；2026-12-14） | 16×16 | 角色（含弓箭手、法師、騎士）、怪物、陷阱；只提到弓箭，無法杖、盾、狀態圖示；角色有固定動畫格 |
| Kenney Game Icons，https://kenney.nl/assets/game-icons | "CC0 License"（2026-12-14） | 頁面未標 | 105 項，內容是手把按鈕、介面提示，不是狀態效果，不適用 |

未列入的原因：DawnLike、game-icons.net、LPC 系列等常被推薦的來源授權是 CC-BY 或 CC-BY-SA／OGA-BY，不是 CC0，與 `docs/assets.md`「一律 CC0」的規則衝突，本次沒有收。我沒有逐一核對這些來源的最新授權頁，這是依一般認知排除，要引進前須個別驗證。

## 四、風格與尺寸適配

- DCSS 為 32×32、帶深色輪廓、紋理細緻、色彩寫實；Kenney 與 0x72 為 16×16、輪廓粗、色塊少。把 16×16 以最近鄰放大兩倍後，像素點變粗一倍，和 DCSS 並排會一眼看出風格斷裂；不放大則尺寸只有一半，與 `artSizes.sprite` 不符。
- 結論：職業、武器、召喚物一律走 DCSS；唯一的缺口（狀態圖示）規模小（約十來個），較合理的做法是用上表暫代，不足的部分自繪 32×32 單色圖示，而不是混入 16×16 素材。

## 五、未能確認

- Kenney 三個素材包的實際內容（含不含弓、法杖、各圖塊像素尺寸）：封包下載連結被網站擋住，只能依頁面文字與預覽圖判斷，未下載解壓縮驗證。
- OpenGameArt 的 DCSS 補充包頁（https://opengameart.org/content/dungeon-crawl-32x32-tiles-supplemental）：2026-12-14 回 403，授權欄未重新確認；本文所有 DCSS 檔名都來自主封包。
- 上表 DCSS 暫代狀態圖的語意是否貼切，需要目視；本次只確認檔案存在與尺寸。
