# 素材清單

遊戲裡用到的第三方素材一律 CC0（公眾領域貢獻宣告，不要求標示出處，商用也可以）。新增或替換素材時在這裡補一列：檔案路徑、來源、作者、授權、取得日期。授權依來源頁面或隨附的 License.txt 確認過才放進 repo。

## 音訊

取得日期都是 2026-12-14。Kenney 的三個素材包隨附的 License.txt 寫明 Creative Commons Zero, CC0（http://creativecommons.org/publicdomain/zero/1.0/）；背景音樂的 OpenGameArt 頁面授權欄標為 CC0（`license-name` 為 CC0）。檔案由原始素材包原封複製，未轉檔、未剪輯，只改了檔名。

| 檔案 | 原檔名 | 來源 | 來源網址 | 作者 | 授權 | 用途 |
| --- | --- | --- | --- | --- | --- | --- |
| `public/audio/hit.ogg` | `knifeSlice.ogg` | Kenney RPG Audio | https://kenney.nl/assets/rpg-audio | Kenney Vleugels (Kenney.nl) | CC0 1.0 | 玩家打中怪物 |
| `public/audio/hurt.ogg` | `impactSoft_heavy_000.ogg` | Kenney Impact Sounds | https://kenney.nl/assets/impact-sounds | Kenney (Kenney.nl) | CC0 1.0 | 怪物打中玩家 |
| `public/audio/level-up.ogg` | `powerUp12.ogg` | Kenney Digital Audio | https://kenney.nl/assets/digital-audio | Kenney (Kenney.nl) | CC0 1.0 | 升級 |
| `public/audio/coin.ogg` | `handleCoins.ogg` | Kenney RPG Audio | https://kenney.nl/assets/rpg-audio | Kenney Vleugels (Kenney.nl) | CC0 1.0 | 撿到金幣 |
| `public/audio/rare-drop.ogg` | `impactBell_heavy_000.ogg` | Kenney Impact Sounds | https://kenney.nl/assets/impact-sounds | Kenney (Kenney.nl) | CC0 1.0 | 稀有以上的道具掉落 |
| `public/audio/epic-drop.ogg` | `impactBell_heavy_001.ogg` | Kenney Impact Sounds | https://kenney.nl/assets/impact-sounds | Kenney (Kenney.nl) | CC0 1.0 | 史詩道具掉落（比稀有掉落更厚重的鐘聲） |
| `public/audio/death.ogg` | `lowDown.ogg` | Kenney Digital Audio | https://kenney.nl/assets/digital-audio | Kenney (Kenney.nl) | CC0 1.0 | 玩家死亡 |
| `public/audio/ambient.ogg` | `dungeon002.ogg` | OpenGameArt「Dungeon Ambience」 | https://opengameart.org/content/dungeon-ambience | yd（OpenGameArt 使用者） | CC0 1.0 | 背景音樂（約 3 分 26 秒，循環播放） |

音訊由 `src/render/audio/` 播放，檔名與音量在 `src/data/audio.ts`。

## 美術

全部來自 Dungeon Crawl Stone Soup 的 32×32 圖塊，CC0。取得日期 2026-12-14。

- 來源頁面：https://opengameart.org/content/dungeon-crawl-32x32-tiles（授權欄 CC0；補充包頁 https://opengameart.org/content/dungeon-crawl-32x32-tiles-supplemental 同為 CC0）。
- 取得的封包：`Dungeon Crawl Stone Soup Full.zip`（https://opengameart.org/sites/default/files/Dungeon%20Crawl%20Stone%20Soup%20Full.zip），內附 `LICENSE.txt`（Creative Commons Zero 1.0 全文）與 `README.txt`（說明 Dungeon Crawl Stone Soup 的美術團隊已簽署放棄著作權、歸 CC0，並列出 2010 年同意釋出的美術名單）。
- 作者：Dungeon Crawl Stone Soup 美術團隊（名單見封包 `README.txt`），封包維護者 Chris Hamons，OpenGameArt 上傳者 MedicineStorm。CC0 不要求標示，這裡是依 README 的請求致謝。
- 不臨摹商業遊戲：素材是 Dungeon Crawl Stone Soup 開源社群自己的圖，不是任何商業遊戲的素材。
- 狀態圖示列（文字加色塊）、遠程攻擊的箭、法術球與範圍預覽都是 Phaser Graphics 程式畫的，沒有外部素材，所以不在 `public/art/`、`src/data/art.ts` 與 `art.test.ts` 的三方對照裡。
- 檔案由 `tools/build-art.py` 從解壓縮後的封包產生，指令見該檔開頭：「原封複製」的檔案只改了檔名；地塊把 32×32 的地面材質以最近鄰取樣貼成 64×32 菱形（一個材質點對一個像素，沒有縮放），建築方塊由兩張牆面與一張屋頂材質組成；角色是 `player/` 底下的圖層疊成一張。這些衍生檔的內容仍是同一份 CC0 素材。
- 美術的資料表在 `src/data/art.ts`（路徑、尺寸、哪個怪物／道具／技能配哪張圖），由 `src/render/art.ts` 在場景 `preload` 載入；`src/core/art.test.ts` 確認資料表與正式內容、檔案三方一致。
- 動作：素材是單張靜態圖，待機、移動、攻擊三種姿勢由 `src/render/actor-sprite.ts` 用位移做出來（待機輕微起伏、移動上下彈跳、攻擊朝目標前撲），不縮放，像素不會糊。

| 檔案 | 封包內來源（相對於封包根目錄的 `Dungeon Crawl Stone Soup Full/`） | 說明 |
| --- | --- | --- |
| `public/art/terrain/grass-0.png` | `floor/grass/grass_0_new.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/grass-1.png` | `floor/grass/grass_1_new.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/grass-2.png` | `floor/grass/grass_2_new.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/road-0.png` | `floor/dirt_0_new.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/road-1.png` | `floor/dirt_1_new.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/road-2.png` | `floor/dirt_2_new.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/stone-0.png` | `floor/cobble_blood_1_new.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/stone-1.png` | `floor/cobble_blood_2_new.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/stone-2.png` | `floor/cobble_blood_3_new.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/water-0.png` | `water/shallow_water.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/water-1.png` | `water/shallow_water_2.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/building-0.png` | `wall/brick_gray_0.png`（左右牆面）、`wall/brick_brown_0.png`（屋頂） | 建築方塊 64×64（衍生）|
| `public/art/terrain/building-1.png` | `wall/brick_gray_1.png`（左右牆面）、`wall/brick_brown_3.png`（屋頂） | 建築方塊 64×64（衍生）|
| `public/art/actors/player.png` | `player/` 圖層：base/human_male.png、legs/pants_brown.png、boots/middle_brown.png、body/chainmail.png、hair/brown_1.png、hand_right/broadsword.png、hand_left/shield_round_2.png | 角色：圖層疊成一張（衍生）|
| `public/art/actors/merchant.png` | `player/` 圖層：base/dwarf_male.png、legs/pants_brown.png、boots/short_brown.png、body/coat_red.png、beard/long_white.png、head/hat_black.png | 角色：圖層疊成一張（衍生）|
| `public/art/actors/storekeeper.png` | `player/` 圖層：base/gnome_male.png、legs/pants_darkgreen.png、boots/short_brown.png、body/jacket_2.png、hair/brown_1.png、cloak/green.png | 角色：圖層疊成一張（衍生）|
| `public/art/actors/priest.png` | `player/` 圖層：base/human_female.png、boots/short_brown.png、body/robe_blue_white.png、head/hood_gray.png | 角色：圖層疊成一張（衍生）|
| `public/art/actors/teleporter.png` | `player/` 圖層：base/elf_male.png、boots/short_brown.png、body/robe_purple.png、head/hood_black_2.png | 角色：圖層疊成一張（衍生）|
| `public/art/actors/quest-giver.png` | `player/` 圖層：base/human_male.png、boots/short_brown.png、body/robe_brown.png、hair/short_white.png、beard/long_white.png、hand_right/quarterstaff_1.png | 角色：圖層疊成一張（衍生）|
| `public/art/actors/guard.png` | `player/` 圖層：base/human_male.png、legs/metal_gray.png、boots/middle_gray.png、body/half_plate.png、head/helm_plume.png、hand_right/spear.png、hand_left/shield_kite_1.png | 角色：圖層疊成一張（衍生）|
| `public/art/actors/recruiter.png` | `player/` 圖層：base/human_male.png、legs/pants_brown.png、boots/middle_brown.png、body/leather_armor.png、cloak/red.png、head/cap_black_1.png、hand_right/axe_short.png | 角色：圖層疊成一張（衍生）|
| `public/art/monsters/ash-beetle.png` | `monster/animals/giant_beetle.png` | 原封複製，只改檔名 |
| `public/art/monsters/ash-fawn.png` | `monster/animals/sheep.png` | 原封複製，只改檔名（溫馴生物，找不到合適的鹿圖，暫代用羊）|
| `public/art/monsters/scorch-gazelle.png` | `monster/animals/yak_new.png` | 原封複製，只改檔名（溫馴生物，找不到合適的羚羊圖，暫代用犛牛）|
| `public/art/monsters/ember-moth.png` | `monster/animals/moth_of_wrath_new.png` | 原封複製，只改檔名 |
| `public/art/monsters/scorch-mantis.png` | `monster/animals/scorpion_new.png` | 原封複製，只改檔名（找不到合適的螳螂圖，暫代用蠍子）|
| `public/art/monsters/ember-crow.png` | `monster/raven.png` | 原封複製，只改檔名 |
| `public/art/monsters/ash-wolf.png` | `monster/animals/wolf.png` | 原封複製，只改檔名 |
| `public/art/monsters/cinder-spitter.png` | `monster/animals/salamander.png` | 原封複製，只改檔名 |
| `public/art/monsters/cinder-boar.png` | `monster/animals/hell_hog_new.png` | 原封複製，只改檔名 |
| `public/art/monsters/magma-imp.png` | `monster/demons/imp.png` | 原封複製，只改檔名 |
| `public/art/monsters/slag-bat.png` | `monster/animals/fire_bat.png` | 原封複製，只改檔名 |
| `public/art/monsters/slag-golem.png` | `monster/nonliving/stone_golem.png` | 原封複製，只改檔名 |
| `public/art/monsters/ash-broodmother.png` | `monster/animals/queen_ant_new.png` | 原封複製，只改檔名 |
| `public/art/monsters/ash-packlord.png` | `monster/animals/warg.png` | 原封複製，只改檔名 |
| `public/art/monsters/forge-colossus.png` | `monster/nonliving/iron_golem.png` | 原封複製，只改檔名 |
| `public/art/items/ash-shell.png` | `item/misc/misc_stone_new.png` | 原封複製，只改檔名 |
| `public/art/items/moth-dust.png` | `item/misc/misc_crystal_new.png` | 原封複製，只改檔名 |
| `public/art/items/wolf-pelt.png` | `item/armor/torso/animal_skin_1_new.png` | 原封複製，只改檔名 |
| `public/art/items/boar-tusk.png` | `item/food/bone.png` | 原封複製，只改檔名 |
| `public/art/items/imp-horn.png` | `item/misc/misc_horn.png` | 原封複製，只改檔名 |
| `public/art/items/golem-core.png` | `item/misc/misc_orb.png` | 原封複製，只改檔名 |
| `public/art/items/rusty-sword.png` | `item/weapon/short_sword_1_new.png` | 原封複製，只改檔名 |
| `public/art/items/veil-fang.png` | `item/weapon/dagger_new.png` | 原封複製，只改檔名 |
| `public/art/items/iron-sword.png` | `item/weapon/long_sword_1_new.png` | 原封複製，只改檔名 |
| `public/art/items/wolf-fang.png` | `item/weapon/falchion_1_new.png` | 原封複製，只改檔名 |
| `public/art/items/cinder-blade.png` | `item/weapon/scimitar_1_new.png` | 原封複製，只改檔名 |
| `public/art/items/magma-axe.png` | `item/weapon/battle_axe_1.png` | 原封複製，只改檔名 |
| `public/art/items/slag-maul.png` | `item/weapon/war_hammer.png` | 原封複製，只改檔名 |
| `public/art/items/leather-vest.png` | `item/armor/torso/leather_armor_1.png` | 原封複製，只改檔名 |
| `public/art/items/carapace-vest.png` | `item/armor/torso/studded_leather_armor.png` | 原封複製，只改檔名 |
| `public/art/items/scale-armor.png` | `item/armor/torso/scale_mail_1_new.png` | 原封複製，只改檔名 |
| `public/art/items/charred-hide.png` | `item/armor/torso/ring_mail_1_new.png` | 原封複製，只改檔名 |
| `public/art/items/slag-mail.png` | `item/armor/torso/banded_mail_1.png` | 原封複製，只改檔名 |
| `public/art/items/ember-plate.png` | `item/armor/torso/plate_mail_1.png` | 原封複製，只改檔名 |
| `public/art/items/ash-bow.png` | `item/weapon/ranged/shortbow_1.png` | 原封複製，只改檔名 |
| `public/art/items/ember-staff.png` | `item/staff/staff_3.png` | 原封複製，只改檔名 |
| `public/art/items/twin-daggers.png` | `item/weapon/dagger_6.png` | 原封複製，只改檔名 |
| `public/art/items/wooden-buckler.png` | `item/armor/shields/buckler_1_new.png` | 原封複製，只改檔名 |
| `public/art/items/iron-kite-shield.png` | `item/armor/shields/shield_2_kite.png` | 原封複製，只改檔名 |
| `public/art/items/leather-cap.png` | `item/armor/headgear/cap_1.png` | 原封複製，只改檔名 |
| `public/art/items/iron-helm.png` | `item/armor/headgear/helmet_2.png` | 原封複製，只改檔名 |
| `public/art/items/cloth-gloves.png` | `item/armor/hands/glove_1_new.png` | 原封複製，只改檔名 |
| `public/art/items/chain-gauntlets.png` | `item/armor/hands/gauntlet_1.png` | 原封複製，只改檔名 |
| `public/art/items/leather-boots.png` | `item/armor/feet/boots_1_brown_new.png` | 原封複製，只改檔名 |
| `public/art/items/iron-greaves.png` | `item/armor/feet/boots_iron_2.png` | 原封複製，只改檔名 |
| `public/art/items/ash-cloak.png` | `item/armor/back/cloak_1_leather.png` | 原封複製，只改檔名 |
| `public/art/items/ember-mantle.png` | `item/armor/back/cloak_2.png` | 原封複製，只改檔名 |
| `public/art/items/bone-charm.png` | `item/amulet/bone_gray.png` | 原封複製，只改檔名 |
| `public/art/items/ember-pendant.png` | `item/amulet/crystal_red.png` | 原封複製，只改檔名 |
| `public/art/items/copper-ring.png` | `item/ring/copper.png` | 原封複製，只改檔名 |
| `public/art/items/ash-signet.png` | `item/ring/iron.png` | 原封複製，只改檔名 |
| `public/art/items/ash-arrow.png` | `item/weapon/ranged/orcish_arrow.png` | 原封複製，只改檔名 |
| `public/art/items/hardened-arrow.png` | `item/weapon/ranged/elven_arrow.png` | 原封複製，只改檔名 |
| `public/art/items/clinging-arrow.png` | `item/weapon/ranged/silver_arrow.png` | 原封複製，只改檔名 |
| `public/art/items/book-battle-fervor.png` | `item/book/dark_blue_new.png` | 原封複製，只改檔名 |
| `public/art/items/moth-bow.png` | `item/weapon/ranged/bow_1.png` | 原封複製，只改檔名 |
| `public/art/items/cinder-twig.png` | `item/staff/staff_1.png` | 原封複製，只改檔名 |
| `public/art/items/moth-knives.png` | `item/weapon/dagger_7.png` | 原封複製，只改檔名 |
| `public/art/items/fang-bow.png` | `item/weapon/ranged/longbow_1.png` | 原封複製，只改檔名 |
| `public/art/items/wolf-bone-staff.png` | `item/staff/staff_5.png` | 原封複製，只改檔名 |
| `public/art/items/fang-knives.png` | `item/weapon/dagger_3.png` | 原封複製，只改檔名 |
| `public/art/items/slag-bow.png` | `item/weapon/ranged/longbow_3.png` | 原封複製，只改檔名 |
| `public/art/items/ember-scepter.png` | `item/staff/staff_7.png` | 原封複製，只改檔名 |
| `public/art/items/slag-knives.png` | `item/weapon/elven_dagger.png` | 原封複製，只改檔名 |
| `public/art/items/ash-weave-robe.png` | `item/armor/torso/robe_1_new.png` | 原封複製，只改檔名 |
| `public/art/items/ember-silk-robe.png` | `item/armor/torso/robe_2_new.png` | 原封複製，只改檔名 |
| `public/art/items/greater-mp-potion.png` | `item/potion/cyan_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-ember-sight.png` | `item/book/light_blue_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-ash-stride.png` | `item/book/light_green_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-fireball.png` | `item/book/red_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-lull.png` | `item/book/purple_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-envenom.png` | `item/book/dark_green_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-shadow-step.png` | `item/book/dark_gray_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-hearth-quake.png` | `item/book/tan_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-draw-flame.png` | `item/book/pink.png` | 原封複製，只改檔名 |
| `public/art/items/book-hearth-wall.png` | `item/book/dark_brown_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-undying-ember.png` | `item/book/light_brown_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-multishot.png` | `item/book/turquoise_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-pierce-shot.png` | `item/book/cyan_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-blood-for-mana.png` | `item/book/magenta_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-frostbind.png` | `item/book/metal_blue_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-ward-of-ash.png` | `item/book/metal_cyan_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-hush.png` | `item/book/light_gray_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-smoke-shroud.png` | `item/book/white_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-firestorm.png` | `item/book/yellow_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-ember-surge.png` | `item/book/metal_green_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-twin-fang.png` | `item/book/leather_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-desperation.png` | `item/book/cloth_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-riposte-stance.png` | `item/book/gold.png` | 原封複製，只改檔名 |
| `public/art/items/book-arrow-rain.png` | `item/book/silver.png` | 原封複製，只改檔名 |
| `public/art/items/book-ember-fall.png` | `item/book/glittering.png` | 原封複製，只改檔名 |
| `public/art/items/book-blood-strike.png` | `item/book/bronze.png` | 原封複製，只改檔名 |
| `public/art/items/hearth-cake.png` | `item/food/bread_ration_new.png` | 原封複製，只改檔名 |
| `public/art/items/smoked-jerky.png` | `item/food/sausage.png` | 原封複製，只改檔名 |
| `public/art/items/game-meat.png` | `item/food/chunk.png` | 原封複製，只改檔名 |
| `public/art/items/hp-potion.png` | `item/potion/ruby_new.png` | 原封複製，只改檔名 |
| `public/art/items/greater-hp-potion.png` | `item/potion/magenta_new.png` | 原封複製，只改檔名 |
| `public/art/items/mp-potion.png` | `item/potion/brilliant_blue_new.png` | 原封複製，只改檔名 |
| `public/art/items/return-scroll.png` | `item/scroll/scroll_new.png` | 原封複製，只改檔名 |
| `public/art/items/attribute-reset.png` | `item/scroll/scroll-purple.png` | 原封複製，只改檔名 |
| `public/art/items/weapon-enhance-scroll.png` | `item/scroll/scroll-red.png` | 原封複製，只改檔名 |
| `public/art/items/armor-enhance-scroll.png` | `item/scroll/scroll-blue.png` | 原封複製，只改檔名 |
| `public/art/items/blaze-weapon-scroll.png` | `item/scroll/scroll-yellow.png` | 原封複製，只改檔名 |
| `public/art/items/blaze-armor-scroll.png` | `item/scroll/scroll-cyan.png` | 原封複製，只改檔名 |
| `public/art/items/transform-scroll-1.png` | `item/scroll/scroll-green.png` | 原封複製，只改檔名 |
| `public/art/items/transform-scroll-2.png` | `item/scroll/scroll-brown.png` | 原封複製，只改檔名 |
| `public/art/items/transform-scroll-3.png` | `item/scroll/scroll-grey.png` | 原封複製，只改檔名 |
| `public/art/items/transform-scroll-4.png` | `item/scroll/scroll_old.png` | 原封複製，只改檔名 |
| `public/art/items/shell-greatsword.png` | `item/weapon/two_handed_sword.png` | 原封複製，只改檔名 |
| `public/art/items/carapace-mace.png` | `item/weapon/mace_1_new.png` | 原封複製，只改檔名 |
| `public/art/items/brood-maul.png` | `item/weapon/morningstar_1_new.png` | 原封複製，只改檔名 |
| `public/art/items/tusk-greatsword.png` | `item/weapon/greatsword_1_new.png` | 原封複製，只改檔名 |
| `public/art/items/boar-hammer.png` | `item/weapon/hammer_2_new.png` | 原封複製，只改檔名 |
| `public/art/items/packlord-maul.png` | `item/weapon/great_flail_1.png` | 原封複製，只改檔名 |
| `public/art/items/magma-mace.png` | `item/weapon/mace_large_1_new.png` | 原封複製，只改檔名 |
| `public/art/items/beetle-mail.png` | `item/armor/torso/chain_mail_1.png` | 原封複製，只改檔名 |
| `public/art/items/beetle-plate.png` | `item/armor/torso/splint_mail_1.png` | 原封複製，只改檔名 |
| `public/art/items/brood-carapace.png` | `item/armor/torso/plate_1.png` | 原封複製，只改檔名 |
| `public/art/items/moth-hood.png` | `item/armor/headgear/hat_1.png` | 原封複製，只改檔名 |
| `public/art/items/moth-silk-gloves.png` | `item/armor/hands/glove_2_new.png` | 原封複製，只改檔名 |
| `public/art/items/moth-slippers.png` | `item/armor/feet/low_boots.png` | 原封複製，只改檔名 |
| `public/art/items/tusk-plate.png` | `item/armor/torso/splint_mail_2.png` | 原封複製，只改檔名 |
| `public/art/items/packlord-plate.png` | `item/armor/torso/plate_mail_2.png` | 原封複製，只改檔名 |
| `public/art/items/wolf-hood.png` | `item/armor/headgear/cap_2.png` | 原封複製，只改檔名 |
| `public/art/items/wolf-gloves.png` | `item/armor/hands/glove_3_new.png` | 原封複製，只改檔名 |
| `public/art/items/wolf-boots.png` | `item/armor/feet/boots_2_jackboots.png` | 原封複製，只改檔名 |
| `public/art/items/slag-hauberk.png` | `item/armor/torso/chain_mail_2.png` | 原封複製，只改檔名 |
| `public/art/items/ember-hood.png` | `item/armor/headgear/elven_leather_helm.png` | 原封複製，只改檔名 |
| `public/art/items/ember-gloves.png` | `item/armor/hands/glove_4_new.png` | 原封複製，只改檔名 |
| `public/art/items/ember-boots.png` | `item/armor/feet/boots_3_stripe_new.png` | 原封複製，只改檔名 |
| `public/art/items/ember-essence.png` | `item/misc/misc_phial.png` | 原封複製，只改檔名 |
| `public/art/items/ember-waymark.png` | `item/misc/misc_disc_new.png` | 原封複製，只改檔名 |
| `public/art/items/gold.png` | `item/gold/gold_pile_10.png` | 原封複製，只改檔名 |
| `public/art/skills/flame-strike.png` | `gui/spells/fire/flame_tongue_new.png` | 原封複製，只改檔名 |
| `public/art/skills/battle-fervor.png` | `gui/spells/enchantment/berserker_rage_new.png` | 原封複製，只改檔名 |
| `public/art/skills/ash-ward.png` | `gui/spells/earth/stoneskin_new.png` | 原封複製，只改檔名 |
| `public/art/skills/hearth-quake.png` | `gui/spells/earth/shatter_new.png` | 原封複製，只改檔名 |
| `public/art/skills/draw-flame.png` | `gui/spells/enchantment/corona.png` | 原封複製，只改檔名 |
| `public/art/skills/hearth-wall.png` | `gui/spells/ice/condensation_shield_new.png` | 原封複製，只改檔名 |
| `public/art/skills/undying-ember.png` | `gui/spells/necromancy/deaths_door_new.png` | 原封複製，只改檔名 |
| `public/art/skills/riposte-stance.png` | `gui/spells/enchantment/sure_blade_new.png` | 原封複製，只改檔名 |
| `public/art/skills/precise-shot.png` | `gui/spells/earth/stone_arrow_new.png` | 原封複製，只改檔名 |
| `public/art/skills/cinder-arrow.png` | `gui/spells/enchantment/slow_new.png` | 原封複製，只改檔名 |
| `public/art/skills/ember-sight.png` | `gui/spells/divination/forescry.png` | 原封複製，只改檔名 |
| `public/art/skills/ash-stride.png` | `gui/spells/air/swiftness_new.png` | 原封複製，只改檔名 |
| `public/art/skills/multishot.png` | `gui/spells/earth/iron_shot_new.png` | 原封複製，只改檔名 |
| `public/art/skills/pierce-shot.png` | `gui/spells/earth/lehudibs_crystal_spear_new.png` | 原封複製，只改檔名 |
| `public/art/skills/blood-for-mana.png` | `gui/spells/necromancy/sublimation_of_blood_new.png` | 原封複製，只改檔名 |
| `public/art/skills/arrow-rain.png` | `gui/spells/earth/sandblast_new.png` | 原封複製，只改檔名 |
| `public/art/skills/firebolt.png` | `gui/spells/fire/throw_flame_new.png` | 原封複製，只改檔名 |
| `public/art/skills/mend.png` | `gui/spells/necromancy/regeneration_new.png` | 原封複製，只改檔名 |
| `public/art/skills/fireball.png` | `gui/spells/fire/fireball_new.png` | 原封複製，只改檔名 |
| `public/art/skills/lull.png` | `gui/spells/ice/ensorcelled_hibernation_new.png` | 原封複製，只改檔名 |
| `public/art/skills/frostbind.png` | `gui/spells/ice/freeze_new.png` | 原封複製，只改檔名 |
| `public/art/skills/ward-of-ash.png` | `gui/spells/ice/ozocubus_armor_new.png` | 原封複製，只改檔名 |
| `public/art/skills/hush.png` | `gui/spells/air/silence_new.png` | 原封複製，只改檔名 |
| `public/art/skills/smoke-shroud.png` | `gui/spells/enchantment/invisibility_new.png` | 原封複製，只改檔名 |
| `public/art/skills/firestorm.png` | `gui/spells/fire/fire_storm_new.png` | 原封複製，只改檔名 |
| `public/art/skills/ember-fall.png` | `gui/spells/fire/delayed_fireball.png` | 原封複製，只改檔名 |
| `public/art/skills/smoke-veil.png` | `gui/spells/enchantment/darkness.png` | 原封複製，只改檔名 |
| `public/art/skills/ambush.png` | `gui/spells/poison/sting_new.png` | 原封複製，只改檔名 |
| `public/art/skills/envenom.png` | `gui/spells/poison/poison_brand.png` | 原封複製，只改檔名 |
| `public/art/skills/shadow-step.png` | `gui/spells/translocation/blink.png` | 原封複製，只改檔名 |
| `public/art/skills/ember-surge.png` | `gui/spells/enchantment/infusion.png` | 原封複製，只改檔名 |
| `public/art/skills/twin-fang.png` | `gui/spells/enchantment/tukimas_dance_new.png` | 原封複製，只改檔名 |
| `public/art/skills/desperation.png` | `gui/spells/necromancy/excruciating_wounds_new.png` | 原封複製，只改檔名 |
| `public/art/skills/blood-strike.png` | `gui/spells/necromancy/pain_new.png` | 原封複製，只改檔名 |
| `public/art/terrain/ash-0.png` | `floor/grey_dirt_0_new.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/ash-1.png` | `floor/grey_dirt_1_new.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/ash-2.png` | `floor/grey_dirt_2_new.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/rubble-0.png` | `floor/pebble_brown_0_new.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/rubble-1.png` | `floor/pebble_brown_1_new.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/rubble-2.png` | `floor/pebble_brown_2_new.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/pit-0.png` | `floor/black_cobalt_1.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/pit-1.png` | `floor/black_cobalt_3.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/ruin-0.png` | `wall/stone_dark_0.png`（左右牆面）、`wall/brick_dark_0.png`（頂面） | 建築方塊 64×64（衍生）|
| `public/art/terrain/ruin-1.png` | `wall/stone_dark_1.png`（左右牆面）、`wall/brick_dark_2.png`（頂面） | 建築方塊 64×64（衍生）|
| `public/art/monsters/rust-claw.png` | `monster/animals/komodo_dragon.png` | 原封複製，只改檔名 |
| `public/art/monsters/soot-bat.png` | `monster/animals/giant_bat.png` | 原封複製，只改檔名 |
| `public/art/monsters/ruin-golem.png` | `monster/nonliving/clay_golem.png` | 原封複製，只改檔名 |
| `public/art/monsters/rust-jerboa.png` | `monster/animals/quokka_new.png` | 原封複製，只改檔名 |
| `public/art/monsters/rust-crown-lord.png` | `monster/animals/basilisk.png` | 原封複製，只改檔名 |
| `public/art/monsters/mine-worm.png` | `monster/animals/rock_worm.png` | 原封複製，只改檔名 |
| `public/art/monsters/glare-bat.png` | `monster/animals/bat.png` | 原封複製，只改檔名 |
| `public/art/monsters/vein-colossus.png` | `monster/nonliving/crystal_golem.png` | 原封複製，只改檔名 |
| `public/art/monsters/ember-miner.png` | `monster/deep_dwarf_berserker.png` | 原封複製，只改檔名 |
| `public/art/monsters/snuffed-overseer.png` | `monster/cyclops_new.png` | 原封複製，只改檔名 |
| `public/art/items/rust-scale.png` | `item/misc/misc_crystal_old.png` | 原封複製，只改檔名 |
| `public/art/items/ruin-core.png` | `item/misc/misc_orb_2.png` | 原封複製，只改檔名 |
| `public/art/items/cinder-grit.png` | `item/misc/misc_stone_old.png` | 原封複製，只改檔名 |
| `public/art/items/vein-crystal.png` | `item/misc/misc_quad.png` | 原封複製，只改檔名 |
| `public/art/items/rust-claw-shard.png` | `item/misc/misc_rune.png` | 原封複製，只改檔名 |
| `public/art/items/superior-hp-potion.png` | `item/potion/orange_new.png` | 原封複製，只改檔名 |
| `public/art/items/superior-mp-potion.png` | `item/potion/sky_blue.png` | 原封複製，只改檔名 |
| `public/art/items/rustfang-saber.png` | `item/weapon/cutlass_3.png` | 原封複製，只改檔名 |
| `public/art/items/corroded-claymore.png` | `item/weapon/claymore_2.png` | 原封複製，只改檔名 |
| `public/art/items/ruin-flail.png` | `item/weapon/spiked_flail_1_new.png` | 原封複製，只改檔名 |
| `public/art/items/soot-longbow.png` | `item/weapon/ranged/longbow_2.png` | 原封複製，只改檔名 |
| `public/art/items/rustwood-staff.png` | `item/staff/staff_4.png` | 原封複製，只改檔名 |
| `public/art/items/batwing-knives.png` | `item/weapon/orcish_dagger.png` | 原封複製，只改檔名 |
| `public/art/items/crownlord-maul.png` | `item/weapon/dire_flail_2.png` | 原封複製，只改檔名 |
| `public/art/items/soot-hood.png` | `item/armor/headgear/hat_2.png` | 原封複製，只改檔名 |
| `public/art/items/soot-gloves.png` | `item/armor/hands/glove_5.png` | 原封複製，只改檔名 |
| `public/art/items/soot-boots.png` | `item/armor/feet/boots_4_green.png` | 原封複製，只改檔名 |
| `public/art/items/rust-silk-robe.png` | `item/armor/torso/robe_3.png` | 原封複製，只改檔名 |
| `public/art/items/rust-scale-mail.png` | `item/armor/torso/scale_mail_2_new.png` | 原封複製，只改檔名 |
| `public/art/items/ruin-plate.png` | `item/armor/torso/banded_mail_2.png` | 原封複製，只改檔名 |
| `public/art/items/crownlord-plate.png` | `item/armor/torso/orcish_platemail.png` | 原封複製，只改檔名 |
| `public/art/items/cinder-saber.png` | `item/weapon/sabre_2.png` | 原封複製，只改檔名 |
| `public/art/items/vein-greataxe.png` | `item/weapon/broad_axe_3.png` | 原封複製，只改檔名 |
| `public/art/items/rockbreaker.png` | `item/weapon/eveningstar_2_new.png` | 原封複製，只改檔名 |
| `public/art/items/lantern-longbow.png` | `item/weapon/ranged/longbow.png` | 原封複製，只改檔名 |
| `public/art/items/quench-staff.png` | `item/staff/staff_8.png` | 原封複製，只改檔名 |
| `public/art/items/shard-knives.png` | `item/weapon/rapier_2.png` | 原封複製，只改檔名 |
| `public/art/items/overseer-maul.png` | `item/weapon/lucern_hammer.png` | 原封複製，只改檔名 |
| `public/art/items/miner-hood.png` | `item/armor/headgear/wizard_hat_1.png` | 原封複製，只改檔名 |
| `public/art/items/miner-gloves.png` | `item/armor/hands/glove_4_gauntlets.png` | 原封複製，只改檔名 |
| `public/art/items/miner-boots.png` | `item/armor/feet/boots_3_stripe_old.png` | 原封複製，只改檔名 |
| `public/art/items/slate-silk-robe.png` | `item/armor/torso/robe_ego_1.png` | 原封複製，只改檔名 |
| `public/art/items/slate-hauberk.png` | `item/armor/torso/elven_scalemail.png` | 原封複製，只改檔名 |
| `public/art/items/slate-plate.png` | `item/armor/torso/orcish_plate_2.png` | 原封複製，只改檔名 |
| `public/art/items/overseer-plate.png` | `item/armor/torso/crystal_plate_mail.png` | 原封複製，只改檔名 |
| `public/art/items/steel-cutlass.png` | `item/weapon/cutlass_5.png` | 原封複製，只改檔名 |
| `public/art/items/steel-greatsword.png` | `item/weapon/greatsword_2.png` | 原封複製，只改檔名 |
| `public/art/items/steel-mace.png` | `item/weapon/mace_2_new.png` | 原封複製，只改檔名 |
| `public/art/items/laminated-bow.png` | `item/weapon/ranged/bow_2.png` | 原封複製，只改檔名 |
| `public/art/items/bronze-staff.png` | `item/staff/staff_2.png` | 原封複製，只改檔名 |
| `public/art/items/steel-daggers.png` | `item/weapon/dagger_old.png` | 原封複製，只改檔名 |
| `public/art/items/steel-helm.png` | `item/armor/headgear/helmet_1.png` | 原封複製，只改檔名 |
| `public/art/items/steel-gauntlets.png` | `item/armor/hands/glove_3_old.png` | 原封複製，只改檔名 |
| `public/art/items/steel-greaves.png` | `item/armor/feet/boots_1_brown_old.png` | 原封複製，只改檔名 |
| `public/art/items/quilted-vest.png` | `item/armor/torso/leather_armor_2.png` | 原封複製，只改檔名 |
| `public/art/items/steel-hauberk.png` | `item/armor/torso/ring_mail_2_new.png` | 原封複製，只改檔名 |
| `public/art/items/steel-plate.png` | `item/armor/torso/chain_mail_3.png` | 原封複製，只改檔名 |
| `public/art/items/warden-cleaver.png` | `item/weapon/orcish_great_sword.png` | 原封複製，只改檔名 |
| `public/art/items/ashhunter-longbow.png` | `item/weapon/ranged/shortbow_3.png` | 原封複製，只改檔名 |
| `public/art/items/flamespeaker-rod.png` | `item/staff/staff_6.png` | 原封複製，只改檔名 |
| `public/art/items/smokewalker-knives.png` | `item/weapon/knife.png` | 原封複製，只改檔名 |
| `public/art/terrain/mud-0.png` | `floor/mud_0.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/mud-1.png` | `floor/mud_1.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/mud-2.png` | `floor/mud_2.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/monsters/marsh-frog.png` | `monster/animals/giant_frog.png` | 原封複製，只改檔名 |
| `public/art/monsters/rot-vine.png` | `monster/fungi_plants/vine_stalker.png` | 原封複製，只改檔名 |
| `public/art/monsters/bog-bone-beast.png` | `monster/undead/bog_body.png` | 原封複製，只改檔名 |
| `public/art/monsters/marsh-egret.png` | `monster/animals/caustic_shrike.png` | 原封複製，只改檔名 |
| `public/art/monsters/bog-elder-toad.png` | `monster/animals/giant_toad.png` | 原封複製，只改檔名 |
| `public/art/items/bastion-saber.png` | `item/weapon/long_sword_2.png` | 原封複製，只改檔名 |
| `public/art/items/bastion-greatsword.png` | `item/weapon/broad_axe_1.png` | 原封複製，只改檔名 |
| `public/art/items/bastion-mace.png` | `item/weapon/mace_3_new.png` | 原封複製，只改檔名 |
| `public/art/items/bastion-crossbow.png` | `item/weapon/ranged/crossbow_2.png` | 原封複製，只改檔名 |
| `public/art/items/bastion-staff.png` | `item/weapon/quarterstaff_2.png` | 原封複製，只改檔名 |
| `public/art/items/bastion-daggers.png` | `item/weapon/short_sword_3.png` | 原封複製，只改檔名 |
| `public/art/items/bastion-helm.png` | `item/armor/headgear/helmet_1_visored.png` | 原封複製，只改檔名 |
| `public/art/items/bastion-vest.png` | `item/armor/torso/leather_armor_3.png` | 原封複製，只改檔名 |
| `public/art/items/bastion-hauberk.png` | `item/armor/torso/ring_mail_2_old.png` | 原封複製，只改檔名 |
| `public/art/items/bastion-plate.png` | `item/armor/torso/scale_mail_1_old.png` | 原封複製，只改檔名 |
| `public/art/items/bogiron-falchion.png` | `item/weapon/falchion_2_new.png` | 原封複製，只改檔名 |
| `public/art/items/mire-greatsword.png` | `item/weapon/greatsword_3_new.png` | 原封複製，只改檔名 |
| `public/art/items/bog-morningstar.png` | `item/weapon/morningstar_2_new.png` | 原封複製，只改檔名 |
| `public/art/items/reed-shortbow.png` | `item/weapon/ranged/shortbow_2.png` | 原封複製，只改檔名 |
| `public/art/items/rotwood-staff.png` | `item/staff/staff_0.png` | 原封複製，只改檔名 |
| `public/art/items/marsh-rapiers.png` | `item/weapon/rapier_1.png` | 原封複製，只改檔名 |
| `public/art/items/elder-toad-maul.png` | `item/weapon/mace_large_2_new.png` | 原封複製，只改檔名 |
| `public/art/items/mire-hood.png` | `item/armor/headgear/helmet_3_new.png` | 原封複製，只改檔名 |
| `public/art/items/mire-gloves.png` | `item/armor/hands/glove_1_old.png` | 原封複製，只改檔名 |
| `public/art/items/mire-boots.png` | `item/armor/feet/boots_iron_2.png` | 原封複製，只改檔名 |
| `public/art/items/bogsilk-robe.png` | `item/armor/torso/robe_1_old.png` | 原封複製，只改檔名 |
| `public/art/items/bogscale-hauberk.png` | `item/armor/torso/scale_mail_3.png` | 原封複製，只改檔名 |
| `public/art/items/bogbone-plate.png` | `item/armor/torso/ring_mail_1_old.png` | 原封複製，只改檔名 |
| `public/art/items/elder-toad-plate.png` | `item/armor/torso/mottled_dragon_armor_new.png` | 原封複製，只改檔名 |
| `public/art/items/marsh-hide.png` | `item/misc/misc_bottle.png` | 原封複製，只改檔名 |
| `public/art/items/rot-fiber.png` | `item/misc/magic_lamp.png` | 原封複製，只改檔名 |
| `public/art/items/bog-marrow.png` | `item/misc/misc_box.png` | 原封複製，只改檔名 |
| `public/art/items/warden-bastion-plate.png` | `item/armor/torso/ice_dragon_armor_new.png` | 原封複製，只改檔名 |
| `public/art/items/ashhunter-gale-hauberk.png` | `item/armor/torso/elven_leather_armor.png` | 原封複製，只改檔名 |
| `public/art/items/flamespeaker-embersilk.png` | `item/armor/torso/robe_ego_2.png` | 原封複製，只改檔名 |
| `public/art/items/smokewalker-duskvest.png` | `item/armor/torso/troll_leather_armor.png` | 原封複製，只改檔名 |
| `public/art/terrain/cliff-0.png` | `wall/stone_2_brown_0.png`（左右牆面）、`wall/pebble_red_0_new.png`（頂面） | 建築方塊 64×64（衍生）|
| `public/art/terrain/cliff-1.png` | `wall/stone_2_brown_1.png`（左右牆面）、`wall/pebble_red_2_new.png`（頂面） | 建築方塊 64×64（衍生）|
| `public/art/monsters/canyon-vulture.png` | `monster/harpy.png` | 原封複製，只改檔名 |
| `public/art/monsters/scorch-goat.png` | `monster/animals/black_sheep.png` | 原封複製，只改檔名 |
| `public/art/monsters/wind-eroded-soldier.png` | `monster/nonliving/gargoyle.png` | 原封複製，只改檔名 |
| `public/art/monsters/gale-warlock.png` | `monster/deep_elf_conjurer.png` | 原封複製，只改檔名 |
| `public/art/monsters/canyon-hare.png` | `monster/animals/grey_rat.png` | 原封複製，只改檔名 |
| `public/art/monsters/scorch-kid.png` | `monster/animals/yak_old.png` | 原封複製，只改檔名 |
| `public/art/monsters/gale-lord.png` | `monster/griffon.png` | 原封複製，只改檔名 |
| `public/art/items/galeforged-scimitar.png` | `item/weapon/scimitar_2.png` | 原封複製，只改檔名 |
| `public/art/items/windcut-claymore.png` | `item/weapon/claymore_3.png` | 原封複製，只改檔名 |
| `public/art/items/cliffbreaker.png` | `item/weapon/eveningstar_3.png` | 原封複製，只改檔名 |
| `public/art/items/scorch-crossbow.png` | `item/weapon/ranged/crossbow_1.png` | 原封複製，只改檔名 |
| `public/art/items/windsinger-staff.png` | `item/staff/staff_9.png` | 原封複製，只改檔名 |
| `public/art/items/gale-rapiers.png` | `item/weapon/rapier_3.png` | 原封複製，只改檔名 |
| `public/art/items/galelord-hammer.png` | `item/weapon/hammer_3.png` | 原封複製，只改檔名 |
| `public/art/items/canyon-hood.png` | `item/armor/headgear/helmet_4.png` | 原封複製，只改檔名 |
| `public/art/items/canyon-gloves.png` | `item/armor/hands/glove_2_old.png` | 原封複製，只改檔名 |
| `public/art/items/canyon-boots.png` | `item/armor/feet/boots_2_jackboots.png` | 原封複製，只改檔名 |
| `public/art/items/dustsilk-robe.png` | `item/armor/torso/robe_2_old.png` | 原封複製，只改檔名 |
| `public/art/items/cliffscale-hauberk.png` | `item/armor/torso/elven_ringmail.png` | 原封複製，只改檔名 |
| `public/art/items/windstone-plate.png` | `item/armor/torso/orcish_ringmail.png` | 原封複製，只改檔名 |
| `public/art/items/galelord-plate.png` | `item/armor/torso/swamp_dragon_armor_new.png` | 原封複製，只改檔名 |
| `public/art/items/vulture-feather.png` | `item/misc/misc_fan_new.png` | 原封複製，只改檔名 |
| `public/art/items/scorch-horn.png` | `item/misc/misc_lantern.png` | 原封複製，只改檔名 |
| `public/art/items/windstone-core.png` | `item/misc/key.png` | 原封複製，只改檔名 |
| `public/art/terrain/vein-0.png` | `floor/lava_0.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/terrain/vein-1.png` | `floor/lava_1.png` | 地塊：32×32 材質貼成 64×32 菱形（衍生）|
| `public/art/monsters/lamp-golem.png` | `monster/nonliving/ushabti.png` | 原封複製，只改檔名 |
| `public/art/monsters/ash-priest.png` | `monster/deep_elf_priest.png` | 原封複製，只改檔名 |
| `public/art/monsters/dimlight-knight.png` | `monster/death_knight.png` | 原封複製，只改檔名 |
| `public/art/monsters/cinder-giant.png` | `monster/fire_giant_old.png` | 原封複製，只改檔名 |
| `public/art/monsters/dimlight-highpriest.png` | `monster/deep_elf_high_priest.png` | 原封複製，只改檔名 |
| `public/art/items/dimlight-katana.png` | `item/weapon/katana.png` | 原封複製，只改檔名 |
| `public/art/items/lamplord-greatsword.png` | `item/weapon/triple_sword_new.png` | 原封複製，只改檔名 |
| `public/art/items/snuffer-flail.png` | `item/weapon/giant_spiked_club_new.png` | 原封複製，只改檔名 |
| `public/art/items/vigil-crossbow.png` | `item/weapon/ranged/arbalest_1.png` | 原封複製，只改檔名 |
| `public/art/items/ashen-litany-staff.png` | `item/weapon/quarterstaff_3.png` | 原封複製，只改檔名 |
| `public/art/items/wickblade-rapiers.png` | `item/weapon/quickblade.png` | 原封複製，只改檔名 |
| `public/art/items/highpriest-mace.png` | `item/weapon/great_flail_2.png` | 原封複製，只改檔名 |
| `public/art/items/vigil-hood.png` | `item/armor/headgear/helmet_5.png` | 原封複製，只改檔名 |
| `public/art/items/vigil-gloves.png` | `item/armor/hands/glove_4_old.png` | 原封複製，只改檔名 |
| `public/art/items/vigil-boots.png` | `item/armor/feet/low_boots.png` | 原封複製，只改檔名 |
| `public/art/items/chapel-silk-robe.png` | `item/armor/torso/robe_art_1.png` | 原封複製，只改檔名 |
| `public/art/items/chapel-hauberk.png` | `item/armor/torso/dwarven_ringmail.png` | 原封複製，只改檔名 |
| `public/art/items/emberknight-plate.png` | `item/armor/torso/blue_dragon_scale_mail_new.png` | 原封複製，只改檔名 |
| `public/art/items/highpriest-plate.png` | `item/armor/torso/gold_dragon_armor_new.png` | 原封複製，只改檔名 |
| `public/art/items/lamp-wick-ash.png` | `item/misc/misc_lamp_new.png` | 原封複製，只改檔名 |
| `public/art/items/sanctum-wax.png` | `item/misc/mirror.png` | 原封複製，只改檔名 |
| `public/art/items/cinder-heart.png` | `item/misc/misc_phial_inert.png` | 原封複製，只改檔名 |
| `public/art/items/dead-wick.png` | `item/misc/misc_stone_inert.png` | 原封複製，只改檔名 |
| `public/art/items/warden-oath-pendant.png` | `item/amulet/cameo_blue.png` | 原封複製，只改檔名 |
| `public/art/items/flamespeaker-spark-pendant.png` | `item/amulet/crystal_green.png` | 原封複製，只改檔名 |
| `public/art/items/ashhunter-wind-cloak.png` | `item/armor/back/cloak_3.png` | 原封複製，只改檔名 |
| `public/art/items/smokewalker-cinder-cloak.png` | `item/armor/back/cloak_4.png` | 原封複製，只改檔名 |
| `public/art/items/ash-whirlblade.png` | `item/weapon/scimitar_1_old.png` | 原封複製，只改檔名 |
| `public/art/items/steel-whirlblade.png` | `item/weapon/scimitar_3.png` | 原封複製，只改檔名 |
| `public/art/items/bastion-whirlblade.png` | `item/weapon/falchion_3.png` | 原封複製，只改檔名 |
| `public/art/items/moth-whirl.png` | `item/weapon/cutlass_1.png` | 原封複製，只改檔名 |
| `public/art/items/fang-whirl.png` | `item/weapon/cutlass_4.png` | 原封複製，只改檔名 |
| `public/art/items/slag-whirl.png` | `item/weapon/cutlass_6.png` | 原封複製，只改檔名 |
| `public/art/items/batwing-whirl.png` | `item/weapon/cutlass_7.png` | 原封複製，只改檔名 |
| `public/art/items/shard-whirl.png` | `item/weapon/cutlass_8.png` | 原封複製，只改檔名 |
| `public/art/items/marsh-whirl.png` | `item/weapon/cutlass_9.png` | 原封複製，只改檔名 |
| `public/art/items/gale-whirl.png` | `item/weapon/falchion_4.png` | 原封複製，只改檔名 |
| `public/art/items/wickblade-whirl.png` | `item/weapon/falchion_5.png` | 原封複製，只改檔名 |
| `public/art/items/bladedancer-whirlblade.png` | `item/weapon/katana_1.png` | 原封複製，只改檔名 |
| `public/art/items/bladedancer-featherguard.png` | `item/armor/torso/orcish_leather_armor.png` | 原封複製，只改檔名 |
| `public/art/items/bladedancer-ember-cloak.png` | `item/armor/artefact/urand_ratskin_cloak.png` | 原封複製，只改檔名 |
| `public/art/items/book-triple-edge.png` | `item/book/book_indigo.png` | 原封複製，只改檔名 |
| `public/art/items/book-phantom-step.png` | `item/book/book_orange.png` | 原封複製，只改檔名 |
| `public/art/items/book-opening.png` | `item/book/plaid_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-dance-flow.png` | `item/book/parchment_new.png` | 原封複製，只改檔名 |
| `public/art/items/book-blade-frenzy.png` | `item/book/copper.png` | 原封複製，只改檔名 |
| `public/art/items/book-ember-dance-awakening.png` | `item/book/book_gray.png` | 原封複製，只改檔名 |
| `public/art/items/book-finale.png` | `item/book/cyan_old.png` | 原封複製，只改檔名 |
| `public/art/skills/swift-cut.png` | `gui/spells/enchantment/sure_blade_old.png` | 原封複製，只改檔名 |
| `public/art/skills/whirl-slash.png` | `gui/spells/air/tornado.png` | 原封複製，只改檔名 |
| `public/art/skills/triple-edge.png` | `gui/spells/enchantment/tukimas_vorpal_blade.png` | 原封複製，只改檔名 |
| `public/art/skills/phantom-step.png` | `gui/spells/translocation/phase_shift_new.png` | 原封複製，只改檔名 |
| `public/art/skills/opening.png` | `gui/spells/necromancy/agony_new.png` | 原封複製，只改檔名 |
| `public/art/skills/dance-flow.png` | `gui/spells/enchantment/song_of_slaying.png` | 原封複製，只改檔名 |
| `public/art/skills/blade-frenzy.png` | `gui/spells/enchantment/haste_new.png` | 原封複製，只改檔名 |
| `public/art/skills/ember-dance-awakening.png` | `gui/spells/fire/inner_flame.png` | 原封複製，只改檔名 |
| `public/art/skills/finale.png` | `gui/spells/fire/bolt_of_magma_new.png` | 原封複製，只改檔名 |
| `public/art/items/ash-lampstaff.png` | `item/rod/rod_0_new.png` | 原封複製，只改檔名 |
| `public/art/items/steel-lampstaff.png` | `item/rod/rod_1_new.png` | 原封複製，只改檔名 |
| `public/art/items/bastion-lampstaff.png` | `item/rod/rod_2_new.png` | 原封複製，只改檔名 |
| `public/art/items/moth-lampstaff.png` | `item/rod/rod_3_new.png` | 原封複製，只改檔名 |
| `public/art/items/fang-lampstaff.png` | `item/rod/rod_4_new.png` | 原封複製，只改檔名 |
| `public/art/items/slag-lampstaff.png` | `item/rod/rod_5_new.png` | 原封複製，只改檔名 |
| `public/art/items/batwing-lampstaff.png` | `item/rod/rod_6_new.png` | 原封複製，只改檔名 |
| `public/art/items/shard-lampstaff.png` | `item/rod/rod_7_new.png` | 原封複製，只改檔名 |
| `public/art/items/marsh-lampstaff.png` | `item/rod/rod_8_new.png` | 原封複製，只改檔名 |
| `public/art/items/gale-lampstaff.png` | `item/rod/rod_9_new.png` | 原封複製，只改檔名 |
| `public/art/items/vigil-lampstaff.png` | `item/rod/rod_0_old.png` | 原封複製，只改檔名 |
| `public/art/items/lampbearer-lampstaff.png` | `item/rod/rod_1_old.png` | 原封複製，只改檔名 |
| `public/art/items/lampbearer-lanternrobe.png` | `item/armor/torso/robe_art_2.png` | 原封複製，只改檔名 |
| `public/art/items/lampbearer-wick-pendant.png` | `item/amulet/face_1_gold.png` | 原封複製，只改檔名 |
| `public/art/items/book-lamp-valor.png` | `item/book/cloth_old.png` | 原封複製，只改檔名 |
| `public/art/items/book-rally-command.png` | `item/book/dark_blue_old.png` | 原封複製，只改檔名 |
| `public/art/items/book-recall-companions.png` | `item/book/dark_brown_old.png` | 原封複製，只改檔名 |
| `public/art/items/book-lamp-wisp.png` | `item/book/dark_gray_old.png` | 原封複製，只改檔名 |
| `public/art/items/book-mass-mend.png` | `item/book/dark_green_old.png` | 原封複製，只改檔名 |
| `public/art/items/book-ember-aegis.png` | `item/book/leather_old.png` | 原封複製，只改檔名 |
| `public/art/items/book-dominion.png` | `item/book/light_blue_old.png` | 原封複製，只改檔名 |
| `public/art/items/book-all-lamps.png` | `item/book/light_brown_old.png` | 原封複製，只改檔名 |
| `public/art/items/book-call-cinder-wisp.png` | `item/book/light_gray_old.png` | 原封複製，只改檔名 |
| `public/art/items/book-call-ash-thralls.png` | `item/book/light_green_old.png` | 原封複製，只改檔名 |
| `public/art/items/book-call-forge-wraith.png` | `item/book/magenta_old.png` | 原封複製，只改檔名 |
| `public/art/skills/lamp-ward.png` | `gui/spells/earth/stoneskin_old.png` | 原封複製，只改檔名 |
| `public/art/skills/lamp-mend.png` | `gui/spells/necromancy/regeneration_old.png` | 原封複製，只改檔名 |
| `public/art/skills/lamp-valor.png` | `gui/spells/enchantment/berserker_rage_old.png` | 原封複製，只改檔名 |
| `public/art/skills/rally-command.png` | `gui/spells/monster/haste_other.png` | 原封複製，只改檔名 |
| `public/art/skills/recall-companions.png` | `gui/spells/summoning/recall_new.png` | 原封複製，只改檔名 |
| `public/art/skills/lamp-wisp.png` | `gui/spells/summoning/summon_butterflies_new.png` | 原封複製，只改檔名 |
| `public/art/skills/mass-mend.png` | `gui/spells/poison/cure_poison_new.png` | 原封複製，只改檔名 |
| `public/art/skills/ember-aegis.png` | `gui/spells/ice/condensation_shield_old.png` | 原封複製，只改檔名 |
| `public/art/skills/dominion.png` | `gui/spells/enchantment/enslavement_old.png` | 原封複製，只改檔名 |
| `public/art/skills/all-lamps.png` | `gui/spells/fire/ring_of_flames_new.png` | 原封複製，只改檔名 |
| `public/art/skills/call-cinder-wisp.png` | `gui/spells/summoning/call_imp_new.png` | 原封複製，只改檔名 |
| `public/art/skills/call-ash-thralls.png` | `gui/spells/summoning/monstrous_menagerie.png` | 原封複製，只改檔名 |
| `public/art/skills/call-forge-wraith.png` | `gui/spells/summoning/summon_guardian_golem.png` | 原封複製，只改檔名 |
