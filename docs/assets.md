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
| `public/audio/death.ogg` | `lowDown.ogg` | Kenney Digital Audio | https://kenney.nl/assets/digital-audio | Kenney (Kenney.nl) | CC0 1.0 | 玩家死亡 |
| `public/audio/ambient.ogg` | `dungeon002.ogg` | OpenGameArt「Dungeon Ambience」 | https://opengameart.org/content/dungeon-ambience | yd（OpenGameArt 使用者） | CC0 1.0 | 背景音樂（約 3 分 26 秒，循環播放） |

音訊由 `src/render/audio/` 播放，檔名與音量在 `src/data/audio.ts`。

## 美術

全部來自 Dungeon Crawl Stone Soup 的 32×32 圖塊，CC0。取得日期 2026-12-14。

- 來源頁面：https://opengameart.org/content/dungeon-crawl-32x32-tiles（授權欄 CC0；補充包頁 https://opengameart.org/content/dungeon-crawl-32x32-tiles-supplemental 同為 CC0）。
- 取得的封包：`Dungeon Crawl Stone Soup Full.zip`（https://opengameart.org/sites/default/files/Dungeon%20Crawl%20Stone%20Soup%20Full.zip），內附 `LICENSE.txt`（Creative Commons Zero 1.0 全文）與 `README.txt`（說明 Dungeon Crawl Stone Soup 的美術團隊已簽署放棄著作權、歸 CC0，並列出 2010 年同意釋出的美術名單）。
- 作者：Dungeon Crawl Stone Soup 美術團隊（名單見封包 `README.txt`），封包維護者 Chris Hamons，OpenGameArt 上傳者 MedicineStorm。CC0 不要求標示，這裡是依 README 的請求致謝。
- 不臨摹商業遊戲：素材是 Dungeon Crawl Stone Soup 開源社群自己的圖，不是任何商業遊戲的素材。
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
| `public/art/actors/guard.png` | `player/` 圖層：base/human_male.png、legs/metal_gray.png、boots/middle_gray.png、body/half_plate.png、head/helm_plume.png、hand_right/spear.png、hand_left/shield_kite_1.png | 角色：圖層疊成一張（衍生）|
| `public/art/monsters/ash-beetle.png` | `monster/animals/giant_beetle.png` | 原封複製，只改檔名 |
| `public/art/monsters/ember-moth.png` | `monster/animals/moth_of_wrath_new.png` | 原封複製，只改檔名 |
| `public/art/monsters/ash-wolf.png` | `monster/animals/wolf.png` | 原封複製，只改檔名 |
| `public/art/monsters/cinder-spitter.png` | `monster/animals/salamander.png` | 原封複製，只改檔名 |
| `public/art/monsters/cinder-boar.png` | `monster/animals/hell_hog_new.png` | 原封複製，只改檔名 |
| `public/art/monsters/magma-imp.png` | `monster/demons/imp.png` | 原封複製，只改檔名 |
| `public/art/monsters/slag-golem.png` | `monster/nonliving/stone_golem.png` | 原封複製，只改檔名 |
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
| `public/art/items/hp-potion.png` | `item/potion/ruby_new.png` | 原封複製，只改檔名 |
| `public/art/items/greater-hp-potion.png` | `item/potion/magenta_new.png` | 原封複製，只改檔名 |
| `public/art/items/mp-potion.png` | `item/potion/brilliant_blue_new.png` | 原封複製，只改檔名 |
| `public/art/items/return-scroll.png` | `item/scroll/scroll_new.png` | 原封複製，只改檔名 |
| `public/art/items/attribute-reset.png` | `item/scroll/scroll-purple.png` | 原封複製，只改檔名 |
| `public/art/items/ember-essence.png` | `item/misc/misc_phial.png` | 原封複製，只改檔名 |
| `public/art/items/gold.png` | `item/gold/gold_pile_10.png` | 原封複製，只改檔名 |
| `public/art/skills/flame-strike.png` | `gui/spells/fire/flame_tongue_new.png` | 原封複製，只改檔名 |
| `public/art/skills/battle-fervor.png` | `gui/spells/enchantment/berserker_rage_new.png` | 原封複製，只改檔名 |
| `public/art/skills/ash-ward.png` | `gui/spells/earth/stoneskin_new.png` | 原封複製，只改檔名 |
