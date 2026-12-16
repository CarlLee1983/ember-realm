"""Ember Realm 美術素材建置：從 Dungeon Crawl Stone Soup 的 CC0 圖塊（見 docs/assets.md）產出 public/art/。

用法：uv run --with pillow python -I tools/build-art.py <DCSS 解壓縮目錄> <輸出目錄>

- 怪物、道具、技能圖示：原封複製（只改檔名）。
- 地塊：把 32x32 的地面材質以最近鄰取樣貼成 64x32 菱形；建築方塊是頂面加左右兩面，共 64x64。
- 角色：把 player/ 底下的圖層疊成一張 32x32。
"""

import shutil
import sys
from pathlib import Path

from PIL import Image

SIZE = 32
TILE_W, TILE_H = 64, 32
BLOCK_H = 32
SHADE = {"left": 0.78, "right": 0.58}

TERRAIN = {
    "grass": ["dungeon/floor/grass/grass_0_new", "dungeon/floor/grass/grass_1_new", "dungeon/floor/grass/grass_2_new"],
    "road": ["dungeon/floor/dirt_0_new", "dungeon/floor/dirt_1_new", "dungeon/floor/dirt_2_new"],
    "stone": ["dungeon/floor/cobble_blood_1_new", "dungeon/floor/cobble_blood_2_new", "dungeon/floor/cobble_blood_3_new"],
    "water": ["dungeon/water/shallow_water", "dungeon/water/shallow_water_2"],
    "ash": ["dungeon/floor/grey_dirt_0_new", "dungeon/floor/grey_dirt_1_new", "dungeon/floor/grey_dirt_2_new"],
    "rubble": ["dungeon/floor/pebble_brown_0_new", "dungeon/floor/pebble_brown_1_new", "dungeon/floor/pebble_brown_2_new"],
    "pit": ["dungeon/floor/black_cobalt_1", "dungeon/floor/black_cobalt_3"],
    "mud": ["dungeon/floor/mud_0", "dungeon/floor/mud_1", "dungeon/floor/mud_2"],
    "vein": ["dungeon/floor/lava_0", "dungeon/floor/lava_1"],
}
BUILDINGS = [("dungeon/wall/brick_gray_0", "dungeon/wall/brick_brown_0"), ("dungeon/wall/brick_gray_1", "dungeon/wall/brick_brown_3")]
CLIFFS = [("dungeon/wall/stone_2_brown_0", "dungeon/wall/pebble_red_0_new"), ("dungeon/wall/stone_2_brown_1", "dungeon/wall/pebble_red_2_new")]
RUINS = [("dungeon/wall/stone_dark_0", "dungeon/wall/brick_dark_0"), ("dungeon/wall/stone_dark_1", "dungeon/wall/brick_dark_2")]

COPIES = {
    "monsters/ash-beetle": "monster/animals/giant_beetle",
    "monsters/ash-fawn": "monster/animals/sheep",
    "monsters/scorch-gazelle": "monster/animals/yak_new",
    "monsters/ember-moth": "monster/animals/moth_of_wrath_new",
    "monsters/scorch-mantis": "monster/animals/scorpion_new",
    "monsters/ember-crow": "monster/raven",
    "monsters/ash-wolf": "monster/animals/wolf",
    "monsters/cinder-spitter": "monster/animals/salamander",
    "monsters/cinder-boar": "monster/animals/hell_hog_new",
    "monsters/magma-imp": "monster/demons/imp",
    "monsters/slag-bat": "monster/animals/fire_bat",
    "monsters/slag-golem": "monster/nonliving/stone_golem",
    "monsters/ash-broodmother": "monster/animals/queen_ant_new",
    "monsters/ash-packlord": "monster/animals/warg",
    "monsters/forge-colossus": "monster/nonliving/iron_golem",
    "items/ash-shell": "item/misc/misc_stone_new",
    "items/moth-dust": "item/misc/misc_crystal_new",
    "items/wolf-pelt": "item/armor/torso/animal_skin_1_new",
    "items/boar-tusk": "item/food/bone",
    "items/imp-horn": "item/misc/misc_horn",
    "items/golem-core": "item/misc/misc_orb",
    "items/rusty-sword": "item/weapon/short_sword_1_new",
    "items/veil-fang": "item/weapon/dagger_new",
    "items/iron-sword": "item/weapon/long_sword_1_new",
    "items/wolf-fang": "item/weapon/falchion_1_new",
    "items/cinder-blade": "item/weapon/scimitar_1_new",
    "items/magma-axe": "item/weapon/battle_axe_1",
    "items/slag-maul": "item/weapon/war_hammer",
    "items/leather-vest": "item/armor/torso/leather_armor_1",
    "items/carapace-vest": "item/armor/torso/studded_leather_armor",
    "items/scale-armor": "item/armor/torso/scale_mail_1_new",
    "items/charred-hide": "item/armor/torso/ring_mail_1_new",
    "items/slag-mail": "item/armor/torso/banded_mail_1",
    "items/ember-plate": "item/armor/torso/plate_mail_1",
    "items/ash-bow": "item/weapon/ranged/shortbow_1",
    "items/ember-staff": "item/staff/staff_3",
    "items/twin-daggers": "item/weapon/dagger_6",
    "items/wooden-buckler": "item/armor/shields/buckler_1_new",
    "items/iron-kite-shield": "item/armor/shields/shield_2_kite",
    "items/leather-cap": "item/armor/headgear/cap_1",
    "items/iron-helm": "item/armor/headgear/helmet_2",
    "items/cloth-gloves": "item/armor/hands/glove_1_new",
    "items/chain-gauntlets": "item/armor/hands/gauntlet_1",
    "items/leather-boots": "item/armor/feet/boots_1_brown_new",
    "items/iron-greaves": "item/armor/feet/boots_iron_2",
    "items/ash-cloak": "item/armor/back/cloak_1_leather",
    "items/ember-mantle": "item/armor/back/cloak_2",
    "items/bone-charm": "item/amulet/bone_gray",
    "items/ember-pendant": "item/amulet/crystal_red",
    "items/copper-ring": "item/ring/copper",
    "items/ash-signet": "item/ring/iron",
    "items/ash-arrow": "item/weapon/ranged/orcish_arrow",
    "items/hardened-arrow": "item/weapon/ranged/elven_arrow",
    "items/clinging-arrow": "item/weapon/ranged/silver_arrow",
    "items/book-battle-fervor": "item/book/dark_blue_new",
    "items/moth-bow": "item/weapon/ranged/bow_1",
    "items/cinder-twig": "item/staff/staff_1",
    "items/moth-knives": "item/weapon/dagger_7",
    "items/fang-bow": "item/weapon/ranged/longbow_1",
    "items/wolf-bone-staff": "item/staff/staff_5",
    "items/fang-knives": "item/weapon/dagger_3",
    "items/slag-bow": "item/weapon/ranged/longbow_3",
    "items/ember-scepter": "item/staff/staff_7",
    "items/slag-knives": "item/weapon/elven_dagger",
    "items/ash-weave-robe": "item/armor/torso/robe_1_new",
    "items/ember-silk-robe": "item/armor/torso/robe_2_new",
    "items/greater-mp-potion": "item/potion/cyan_new",
    "items/book-ember-sight": "item/book/light_blue_new",
    "items/book-ash-stride": "item/book/light_green_new",
    "items/book-fireball": "item/book/red_new",
    "items/book-lull": "item/book/purple_new",
    "items/book-envenom": "item/book/dark_green_new",
    "items/book-shadow-step": "item/book/dark_gray_new",
    "items/book-hearth-quake": "item/book/tan_new",
    "items/book-draw-flame": "item/book/pink",
    "items/book-hearth-wall": "item/book/dark_brown_new",
    "items/book-undying-ember": "item/book/light_brown_new",
    "items/book-multishot": "item/book/turquoise_new",
    "items/book-pierce-shot": "item/book/cyan_new",
    "items/book-blood-for-mana": "item/book/magenta_new",
    "items/book-frostbind": "item/book/metal_blue_new",
    "items/book-ward-of-ash": "item/book/metal_cyan_new",
    "items/book-hush": "item/book/light_gray_new",
    "items/book-smoke-shroud": "item/book/white_new",
    "items/book-firestorm": "item/book/yellow_new",
    "items/book-ember-surge": "item/book/metal_green_new",
    "items/book-twin-fang": "item/book/leather_new",
    "items/book-desperation": "item/book/cloth_new",
    "items/book-riposte-stance": "item/book/gold",
    "items/book-arrow-rain": "item/book/silver",
    "items/book-ember-fall": "item/book/glittering",
    "items/book-blood-strike": "item/book/bronze",
    "items/hp-potion": "item/potion/ruby_new",
    "items/greater-hp-potion": "item/potion/magenta_new",
    "items/mp-potion": "item/potion/brilliant_blue_new",
    "items/return-scroll": "item/scroll/scroll_new",
    "items/attribute-reset": "item/scroll/scroll-purple",
    "items/ember-essence": "item/misc/misc_phial",
    "items/ember-waymark": "item/misc/misc_disc_new",
    "items/weapon-enhance-scroll": "item/scroll/scroll-red",
    "items/armor-enhance-scroll": "item/scroll/scroll-blue",
    "items/blaze-weapon-scroll": "item/scroll/scroll-yellow",
    "items/blaze-armor-scroll": "item/scroll/scroll-cyan",
    "items/transform-scroll-1": "item/scroll/scroll-green",
    "items/transform-scroll-2": "item/scroll/scroll-brown",
    "items/transform-scroll-3": "item/scroll/scroll-grey",
    "items/transform-scroll-4": "item/scroll/scroll_old",
    "items/shell-greatsword": "item/weapon/two_handed_sword",
    "items/carapace-mace": "item/weapon/mace_1_new",
    "items/brood-maul": "item/weapon/morningstar_1_new",
    "items/tusk-greatsword": "item/weapon/greatsword_1_new",
    "items/boar-hammer": "item/weapon/hammer_2_new",
    "items/packlord-maul": "item/weapon/great_flail_1",
    "items/magma-mace": "item/weapon/mace_large_1_new",
    "items/beetle-mail": "item/armor/torso/chain_mail_1",
    "items/beetle-plate": "item/armor/torso/splint_mail_1",
    "items/brood-carapace": "item/armor/torso/plate_1",
    "items/moth-hood": "item/armor/headgear/hat_1",
    "items/moth-silk-gloves": "item/armor/hands/glove_2_new",
    "items/moth-slippers": "item/armor/feet/low_boots",
    "items/tusk-plate": "item/armor/torso/splint_mail_2",
    "items/packlord-plate": "item/armor/torso/plate_mail_2",
    "items/wolf-hood": "item/armor/headgear/cap_2",
    "items/wolf-gloves": "item/armor/hands/glove_3_new",
    "items/wolf-boots": "item/armor/feet/boots_2_jackboots",
    "items/slag-hauberk": "item/armor/torso/chain_mail_2",
    "items/ember-hood": "item/armor/headgear/elven_leather_helm",
    "items/ember-gloves": "item/armor/hands/glove_4_new",
    "items/ember-boots": "item/armor/feet/boots_3_stripe_new",
    "monsters/rust-claw": "monster/animals/komodo_dragon",
    "monsters/soot-bat": "monster/animals/giant_bat",
    "monsters/ruin-golem": "monster/nonliving/clay_golem",
    "monsters/rust-jerboa": "monster/animals/quokka_new",
    "monsters/rust-crown-lord": "monster/animals/basilisk",
    "monsters/mine-worm": "monster/animals/rock_worm",
    "monsters/glare-bat": "monster/animals/bat",
    "monsters/vein-colossus": "monster/nonliving/crystal_golem",
    "monsters/ember-miner": "monster/deep_dwarf_berserker",
    "monsters/snuffed-overseer": "monster/cyclops_new",
    "items/rust-scale": "item/misc/misc_crystal_old",
    "items/ruin-core": "item/misc/misc_orb_2",
    "items/cinder-grit": "item/misc/misc_stone_old",
    "items/vein-crystal": "item/misc/misc_quad",
    "items/rust-claw-shard": "item/misc/misc_rune",
    "items/superior-hp-potion": "item/potion/orange_new",
    "items/superior-mp-potion": "item/potion/sky_blue",
    "items/rustfang-saber": "item/weapon/cutlass_3",
    "items/corroded-claymore": "item/weapon/claymore_2",
    "items/ruin-flail": "item/weapon/spiked_flail_1_new",
    "items/soot-longbow": "item/weapon/ranged/longbow_2",
    "items/rustwood-staff": "item/staff/staff_4",
    "items/batwing-knives": "item/weapon/orcish_dagger",
    "items/crownlord-maul": "item/weapon/dire_flail_2",
    "items/soot-hood": "item/armor/headgear/hat_2",
    "items/soot-gloves": "item/armor/hands/glove_5",
    "items/soot-boots": "item/armor/feet/boots_4_green",
    "items/rust-silk-robe": "item/armor/torso/robe_3",
    "items/rust-scale-mail": "item/armor/torso/scale_mail_2_new",
    "items/ruin-plate": "item/armor/torso/banded_mail_2",
    "items/crownlord-plate": "item/armor/torso/orcish_platemail",
    "items/cinder-saber": "item/weapon/sabre_2",
    "items/vein-greataxe": "item/weapon/broad_axe_3",
    "items/rockbreaker": "item/weapon/eveningstar_2_new",
    "items/lantern-longbow": "item/weapon/ranged/longbow",
    "items/quench-staff": "item/staff/staff_8",
    "items/shard-knives": "item/weapon/rapier_2",
    "items/overseer-maul": "item/weapon/lucern_hammer",
    "items/miner-hood": "item/armor/headgear/wizard_hat_1",
    "items/miner-gloves": "item/armor/hands/glove_4_gauntlets",
    "items/miner-boots": "item/armor/feet/boots_3_stripe_old",
    "items/slate-silk-robe": "item/armor/torso/robe_ego_1",
    "items/slate-hauberk": "item/armor/torso/elven_scalemail",
    "items/slate-plate": "item/armor/torso/orcish_plate_2",
    "items/overseer-plate": "item/armor/torso/crystal_plate_mail",
    "items/steel-cutlass": "item/weapon/cutlass_5",
    "items/steel-greatsword": "item/weapon/greatsword_2",
    "items/steel-mace": "item/weapon/mace_2_new",
    "items/laminated-bow": "item/weapon/ranged/bow_2",
    "items/bronze-staff": "item/staff/staff_2",
    "items/steel-daggers": "item/weapon/dagger_old",
    "items/steel-helm": "item/armor/headgear/helmet_1",
    "items/steel-gauntlets": "item/armor/hands/glove_3_old",
    "items/steel-greaves": "item/armor/feet/boots_1_brown_old",
    "items/quilted-vest": "item/armor/torso/leather_armor_2",
    "items/steel-hauberk": "item/armor/torso/ring_mail_2_new",
    "items/steel-plate": "item/armor/torso/chain_mail_3",
    "items/warden-cleaver": "item/weapon/orcish_great_sword",
    "items/ashhunter-longbow": "item/weapon/ranged/shortbow_3",
    "items/flamespeaker-rod": "item/staff/staff_6",
    "items/smokewalker-knives": "item/weapon/knife",
    "monsters/marsh-frog": "monster/animals/giant_frog",
    "monsters/rot-vine": "monster/fungi_plants/vine_stalker",
    "monsters/bog-bone-beast": "monster/undead/bog_body",
    "monsters/marsh-egret": "monster/animals/caustic_shrike",
    "monsters/bog-elder-toad": "monster/animals/giant_toad",
    "items/bastion-saber": "item/weapon/long_sword_2",
    "items/bastion-greatsword": "item/weapon/broad_axe_1",
    "items/bastion-mace": "item/weapon/mace_3_new",
    "items/bastion-crossbow": "item/weapon/ranged/crossbow_2",
    "items/bastion-staff": "item/weapon/quarterstaff_2",
    "items/bastion-daggers": "item/weapon/short_sword_3",
    "items/bastion-helm": "item/armor/headgear/helmet_1_visored",
    "items/bastion-vest": "item/armor/torso/leather_armor_3",
    "items/bastion-hauberk": "item/armor/torso/ring_mail_2_old",
    "items/bastion-plate": "item/armor/torso/scale_mail_1_old",
    "items/bogiron-falchion": "item/weapon/falchion_2_new",
    "items/mire-greatsword": "item/weapon/greatsword_3_new",
    "items/bog-morningstar": "item/weapon/morningstar_2_new",
    "items/reed-shortbow": "item/weapon/ranged/shortbow_2",
    "items/rotwood-staff": "item/staff/staff_0",
    "items/marsh-rapiers": "item/weapon/rapier_1",
    "items/elder-toad-maul": "item/weapon/mace_large_2_new",
    "items/mire-hood": "item/armor/headgear/helmet_3_new",
    "items/mire-gloves": "item/armor/hands/glove_1_old",
    "items/mire-boots": "item/armor/feet/boots_iron_2",
    "items/bogsilk-robe": "item/armor/torso/robe_1_old",
    "items/bogscale-hauberk": "item/armor/torso/scale_mail_3",
    "items/bogbone-plate": "item/armor/torso/ring_mail_1_old",
    "items/elder-toad-plate": "item/armor/torso/mottled_dragon_armor_new",
    "items/marsh-hide": "item/misc/misc_bottle",
    "items/rot-fiber": "item/misc/magic_lamp",
    "items/bog-marrow": "item/misc/misc_box",
    "items/warden-bastion-plate": "item/armor/torso/ice_dragon_armor_new",
    "items/ashhunter-gale-hauberk": "item/armor/torso/elven_leather_armor",
    "items/flamespeaker-embersilk": "item/armor/torso/robe_ego_2",
    "items/smokewalker-duskvest": "item/armor/torso/troll_leather_armor",
    "monsters/canyon-vulture": "monster/harpy",
    "monsters/scorch-goat": "monster/animals/black_sheep",
    "monsters/wind-eroded-soldier": "monster/nonliving/gargoyle",
    "monsters/gale-warlock": "monster/deep_elf_conjurer",
    "monsters/canyon-hare": "monster/animals/grey_rat",
    "monsters/scorch-kid": "monster/animals/yak_old",
    "monsters/gale-lord": "monster/griffon",
    "items/galeforged-scimitar": "item/weapon/scimitar_2",
    "items/windcut-claymore": "item/weapon/claymore_3",
    "items/cliffbreaker": "item/weapon/eveningstar_3",
    "items/scorch-crossbow": "item/weapon/ranged/crossbow_1",
    "items/windsinger-staff": "item/staff/staff_9",
    "items/gale-rapiers": "item/weapon/rapier_3",
    "items/galelord-hammer": "item/weapon/hammer_3",
    "items/canyon-hood": "item/armor/headgear/helmet_4",
    "items/canyon-gloves": "item/armor/hands/glove_2_old",
    "items/canyon-boots": "item/armor/feet/boots_2_jackboots",
    "items/dustsilk-robe": "item/armor/torso/robe_2_old",
    "items/cliffscale-hauberk": "item/armor/torso/elven_ringmail",
    "items/windstone-plate": "item/armor/torso/orcish_ringmail",
    "items/galelord-plate": "item/armor/torso/swamp_dragon_armor_new",
    "items/vulture-feather": "item/misc/misc_fan_new",
    "items/scorch-horn": "item/misc/misc_lantern",
    "items/windstone-core": "item/misc/key",
    "monsters/lamp-golem": "monster/nonliving/ushabti",
    "monsters/ash-priest": "monster/deep_elf_priest",
    "monsters/dimlight-knight": "monster/death_knight",
    "monsters/cinder-giant": "monster/fire_giant_old",
    "monsters/dimlight-highpriest": "monster/deep_elf_high_priest",
    "items/dimlight-katana": "item/weapon/katana",
    "items/lamplord-greatsword": "item/weapon/triple_sword_new",
    "items/snuffer-flail": "item/weapon/giant_spiked_club_new",
    "items/vigil-crossbow": "item/weapon/ranged/arbalest_1",
    "items/ashen-litany-staff": "item/weapon/quarterstaff_3",
    "items/wickblade-rapiers": "item/weapon/quickblade",
    "items/highpriest-mace": "item/weapon/great_flail_2",
    "items/vigil-hood": "item/armor/headgear/helmet_5",
    "items/vigil-gloves": "item/armor/hands/glove_4_old",
    "items/vigil-boots": "item/armor/feet/low_boots",
    "items/chapel-silk-robe": "item/armor/torso/robe_art_1",
    "items/chapel-hauberk": "item/armor/torso/dwarven_ringmail",
    "items/emberknight-plate": "item/armor/torso/blue_dragon_scale_mail_new",
    "items/highpriest-plate": "item/armor/torso/gold_dragon_armor_new",
    "items/lamp-wick-ash": "item/misc/misc_lamp_new",
    "items/sanctum-wax": "item/misc/mirror",
    "items/cinder-heart": "item/misc/misc_phial_inert",
    "items/dead-wick": "item/misc/misc_stone_inert",
    "items/warden-oath-pendant": "item/amulet/cameo_blue",
    "items/flamespeaker-spark-pendant": "item/amulet/crystal_green",
    "items/ashhunter-wind-cloak": "item/armor/back/cloak_3",
    "items/smokewalker-cinder-cloak": "item/armor/back/cloak_4",
    "items/gold": "item/gold/gold_pile_10",
    "skills/flame-strike": "gui/spells/fire/flame_tongue_new",
    "skills/battle-fervor": "gui/spells/enchantment/berserker_rage_new",
    "skills/ash-ward": "gui/spells/earth/stoneskin_new",
    "skills/hearth-quake": "gui/spells/earth/shatter_new",
    "skills/draw-flame": "gui/spells/enchantment/corona",
    "skills/hearth-wall": "gui/spells/ice/condensation_shield_new",
    "skills/undying-ember": "gui/spells/necromancy/deaths_door_new",
    "skills/riposte-stance": "gui/spells/enchantment/sure_blade_new",
    "skills/precise-shot": "gui/spells/earth/stone_arrow_new",
    "skills/cinder-arrow": "gui/spells/enchantment/slow_new",
    "skills/ember-sight": "gui/spells/divination/forescry",
    "skills/ash-stride": "gui/spells/air/swiftness_new",
    "skills/multishot": "gui/spells/earth/iron_shot_new",
    "skills/pierce-shot": "gui/spells/earth/lehudibs_crystal_spear_new",
    "skills/blood-for-mana": "gui/spells/necromancy/sublimation_of_blood_new",
    "skills/arrow-rain": "gui/spells/earth/sandblast_new",
    "skills/firebolt": "gui/spells/fire/throw_flame_new",
    "skills/mend": "gui/spells/necromancy/regeneration_new",
    "skills/fireball": "gui/spells/fire/fireball_new",
    "skills/lull": "gui/spells/ice/ensorcelled_hibernation_new",
    "skills/frostbind": "gui/spells/ice/freeze_new",
    "skills/ward-of-ash": "gui/spells/ice/ozocubus_armor_new",
    "skills/hush": "gui/spells/air/silence_new",
    "skills/smoke-shroud": "gui/spells/enchantment/invisibility_new",
    "skills/firestorm": "gui/spells/fire/fire_storm_new",
    "skills/ember-fall": "gui/spells/fire/delayed_fireball",
    "skills/smoke-veil": "gui/spells/enchantment/darkness",
    "skills/ambush": "gui/spells/poison/sting_new",
    "skills/envenom": "gui/spells/poison/poison_brand",
    "skills/shadow-step": "gui/spells/translocation/blink",
    "skills/ember-surge": "gui/spells/enchantment/infusion",
    "skills/twin-fang": "gui/spells/enchantment/tukimas_dance_new",
    "skills/desperation": "gui/spells/necromancy/excruciating_wounds_new",
    "skills/blood-strike": "gui/spells/necromancy/pain_new",
    "items/ash-whirlblade": "item/weapon/scimitar_1_old",
    "items/steel-whirlblade": "item/weapon/scimitar_3",
    "items/bastion-whirlblade": "item/weapon/falchion_3",
    "items/moth-whirl": "item/weapon/cutlass_1",
    "items/fang-whirl": "item/weapon/cutlass_4",
    "items/slag-whirl": "item/weapon/cutlass_6",
    "items/batwing-whirl": "item/weapon/cutlass_7",
    "items/shard-whirl": "item/weapon/cutlass_8",
    "items/marsh-whirl": "item/weapon/cutlass_9",
    "items/gale-whirl": "item/weapon/falchion_4",
    "items/wickblade-whirl": "item/weapon/falchion_5",
    "items/bladedancer-whirlblade": "item/weapon/katana_1",
    "items/bladedancer-featherguard": "item/armor/torso/orcish_leather_armor",
    "items/bladedancer-ember-cloak": "item/armor/artefact/urand_ratskin_cloak",
    "items/book-triple-edge": "item/book/book_indigo",
    "items/book-phantom-step": "item/book/book_orange",
    "items/book-opening": "item/book/plaid_new",
    "items/book-dance-flow": "item/book/parchment_new",
    "items/book-blade-frenzy": "item/book/copper",
    "items/book-ember-dance-awakening": "item/book/book_gray",
    "items/book-finale": "item/book/cyan_old",
    "skills/swift-cut": "gui/spells/enchantment/sure_blade_old",
    "skills/whirl-slash": "gui/spells/air/tornado",
    "skills/triple-edge": "gui/spells/enchantment/tukimas_vorpal_blade",
    "skills/phantom-step": "gui/spells/translocation/phase_shift_new",
    "skills/opening": "gui/spells/necromancy/agony_new",
    "skills/dance-flow": "gui/spells/enchantment/song_of_slaying",
    "skills/blade-frenzy": "gui/spells/enchantment/haste_new",
    "skills/ember-dance-awakening": "gui/spells/fire/inner_flame",
    "skills/finale": "gui/spells/fire/bolt_of_magma_new",
    "items/ash-lampstaff": "item/rod/rod_0_new",
    "items/steel-lampstaff": "item/rod/rod_1_new",
    "items/bastion-lampstaff": "item/rod/rod_2_new",
    "items/moth-lampstaff": "item/rod/rod_3_new",
    "items/fang-lampstaff": "item/rod/rod_4_new",
    "items/slag-lampstaff": "item/rod/rod_5_new",
    "items/batwing-lampstaff": "item/rod/rod_6_new",
    "items/shard-lampstaff": "item/rod/rod_7_new",
    "items/marsh-lampstaff": "item/rod/rod_8_new",
    "items/gale-lampstaff": "item/rod/rod_9_new",
    "items/vigil-lampstaff": "item/rod/rod_0_old",
    "items/lampbearer-lampstaff": "item/rod/rod_1_old",
    "items/lampbearer-lanternrobe": "item/armor/torso/robe_art_2",
    "items/lampbearer-wick-pendant": "item/amulet/face_1_gold",
    "items/book-lamp-valor": "item/book/cloth_old",
    "items/book-rally-command": "item/book/dark_blue_old",
    "items/book-recall-companions": "item/book/dark_brown_old",
    "items/book-lamp-wisp": "item/book/dark_gray_old",
    "items/book-mass-mend": "item/book/dark_green_old",
    "items/book-ember-aegis": "item/book/leather_old",
    "items/book-dominion": "item/book/light_blue_old",
    "items/book-all-lamps": "item/book/light_brown_old",
    "items/book-call-cinder-wisp": "item/book/light_gray_old",
    "items/book-call-ash-thralls": "item/book/light_green_old",
    "items/book-call-forge-wraith": "item/book/magenta_old",
    "skills/lamp-ward": "gui/spells/earth/stoneskin_old",
    "skills/lamp-mend": "gui/spells/necromancy/regeneration_old",
    "skills/lamp-valor": "gui/spells/enchantment/berserker_rage_old",
    "skills/rally-command": "gui/spells/monster/haste_other",
    "skills/recall-companions": "gui/spells/summoning/recall_new",
    "skills/lamp-wisp": "gui/spells/summoning/summon_butterflies_new",
    "skills/mass-mend": "gui/spells/poison/cure_poison_new",
    "skills/ember-aegis": "gui/spells/ice/condensation_shield_old",
    "skills/dominion": "gui/spells/enchantment/enslavement_old",
    "skills/all-lamps": "gui/spells/fire/ring_of_flames_new",
    "skills/call-cinder-wisp": "gui/spells/summoning/call_imp_new",
    "skills/call-ash-thralls": "gui/spells/summoning/monstrous_menagerie",
    "skills/call-forge-wraith": "gui/spells/summoning/summon_guardian_golem",
}

DOLLS = {
    "actors/player": ["base/human_male", "legs/pants_brown", "boots/middle_brown", "body/chainmail", "hair/brown_1", "hand_right/broadsword", "hand_left/shield_round_2"],
    "actors/merchant": ["base/dwarf_male", "legs/pants_brown", "boots/short_brown", "body/coat_red", "beard/long_white", "head/hat_black"],
    "actors/storekeeper": ["base/gnome_male", "legs/pants_darkgreen", "boots/short_brown", "body/jacket_2", "hair/brown_1", "cloak/green"],
    "actors/priest": ["base/human_female", "boots/short_brown", "body/robe_blue_white", "head/hood_gray"],
    "actors/teleporter": ["base/elf_male", "boots/short_brown", "body/robe_purple", "head/hood_black_2"],
    "actors/quest-giver": ["base/human_male", "boots/short_brown", "body/robe_brown", "hair/short_white", "beard/long_white", "hand_right/quarterstaff_1"],
    "actors/guard": ["base/human_male", "legs/metal_gray", "boots/middle_gray", "body/half_plate", "head/helm_plume", "hand_right/spear", "hand_left/shield_kite_1"],
    "actors/recruiter": ["base/human_male", "legs/pants_brown", "boots/middle_brown", "body/leather_armor", "cloak/red", "head/cap_black_1", "hand_right/axe_short"],
}


def load(src: Path, name: str) -> Image.Image:
    image = Image.open(src / f"{name}.png").convert("RGBA")
    assert image.size == (SIZE, SIZE), (name, image.size)
    return image


def flat_tile(texture: Image.Image) -> Image.Image:
    """32x32 材質貼到 64x32 菱形：頂點對材質左上角，一個材質點對一個像素。"""
    out = Image.new("RGBA", (TILE_W, TILE_H))
    for y in range(TILE_H):
        for x in range(TILE_W):
            dx, dy = x + 0.5 - TILE_W / 2, y + 0.5 - TILE_H / 2
            if abs(dx) / (TILE_W / 2) + abs(dy) / (TILE_H / 2) > 1:
                continue
            u = min(SIZE - 1, max(0, int((dx + 2 * dy) / 2 + SIZE / 2)))
            v = min(SIZE - 1, max(0, int((2 * dy - dx) / 2 + SIZE / 2)))
            out.putpixel((x, y), texture.getpixel((u, v)))
    return out


def shaded(pixel: tuple[int, int, int, int], factor: float) -> tuple[int, int, int, int]:
    r, g, b, a = pixel
    return (int(r * factor), int(g * factor), int(b * factor), a)


def block(side: Image.Image, roof: Image.Image) -> Image.Image:
    """64x64 方塊：頂面菱形在上、左右兩面各 32 高；底面菱形的中心在 (32, 48)。"""
    out = Image.new("RGBA", (TILE_W, TILE_H + BLOCK_H))
    for x in range(TILE_W):
        left = x < TILE_W // 2
        top = TILE_H // 2 + (x + 0.5) / 2 if left else TILE_H - (x - TILE_W // 2 + 0.5) / 2
        for y in range(TILE_H + BLOCK_H):
            row = y + 0.5 - top
            if 0 <= row < BLOCK_H:
                u = x if left else x - TILE_W // 2
                out.putpixel((x, y), shaded(side.getpixel((u, int(row))), SHADE["left" if left else "right"]))
    out.alpha_composite(flat_tile(roof))
    return out


def doll(src: Path, layers: list[str]) -> Image.Image:
    out = Image.new("RGBA", (SIZE, SIZE))
    for layer in layers:
        out.alpha_composite(load(src / "player", layer))
    return out


def save(image: Image.Image, dest: Path, name: str) -> None:
    path = dest / f"{name}.png"
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, optimize=True)


def main(src: Path, dest: Path) -> None:
    for terrain, names in TERRAIN.items():
        for index, name in enumerate(names):
            save(flat_tile(load(src, name)), dest, f"terrain/{terrain}-{index}")
    for index, (side, roof) in enumerate(BUILDINGS):
        save(block(load(src, side), load(src, roof)), dest, f"terrain/building-{index}")
    for index, (side, roof) in enumerate(RUINS):
        save(block(load(src, side), load(src, roof)), dest, f"terrain/ruin-{index}")
    for index, (side, roof) in enumerate(CLIFFS):
        save(block(load(src, side), load(src, roof)), dest, f"terrain/cliff-{index}")
    for target, source in COPIES.items():
        path = dest / f"{target}.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src / f"{source}.png", path)
    for target, layers in DOLLS.items():
        save(doll(src, layers), dest, target)


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
