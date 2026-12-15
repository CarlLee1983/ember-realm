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
}
BUILDINGS = [("dungeon/wall/brick_gray_0", "dungeon/wall/brick_brown_0"), ("dungeon/wall/brick_gray_1", "dungeon/wall/brick_brown_3")]

COPIES = {
    "monsters/ash-beetle": "monster/animals/giant_beetle",
    "monsters/ember-moth": "monster/animals/moth_of_wrath_new",
    "monsters/ash-wolf": "monster/animals/wolf",
    "monsters/cinder-spitter": "monster/animals/salamander",
    "monsters/cinder-boar": "monster/animals/hell_hog_new",
    "monsters/magma-imp": "monster/demons/imp",
    "monsters/slag-golem": "monster/nonliving/stone_golem",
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
    "items/hp-potion": "item/potion/ruby_new",
    "items/greater-hp-potion": "item/potion/magenta_new",
    "items/mp-potion": "item/potion/brilliant_blue_new",
    "items/return-scroll": "item/scroll/scroll_new",
    "items/attribute-reset": "item/scroll/scroll-purple",
    "items/ember-essence": "item/misc/misc_phial",
    "items/gold": "item/gold/gold_pile_10",
    "skills/flame-strike": "gui/spells/fire/flame_tongue_new",
    "skills/battle-fervor": "gui/spells/enchantment/berserker_rage_new",
    "skills/ash-ward": "gui/spells/earth/stoneskin_new",
}

DOLLS = {
    "actors/player": ["base/human_male", "legs/pants_brown", "boots/middle_brown", "body/chainmail", "hair/brown_1", "hand_right/broadsword", "hand_left/shield_round_2"],
    "actors/merchant": ["base/dwarf_male", "legs/pants_brown", "boots/short_brown", "body/coat_red", "beard/long_white", "head/hat_black"],
    "actors/storekeeper": ["base/gnome_male", "legs/pants_darkgreen", "boots/short_brown", "body/jacket_2", "hair/brown_1", "cloak/green"],
    "actors/guard": ["base/human_male", "legs/metal_gray", "boots/middle_gray", "body/half_plate", "head/helm_plume", "hand_right/spear", "hand_left/shield_kite_1"],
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
    for target, source in COPIES.items():
        path = dest / f"{target}.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src / f"{source}.png", path)
    for target, layers in DOLLS.items():
        save(doll(src, layers), dest, target)


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
