import type { NpcRole, Terrain } from '../core/map'

/**
 * 美術檔放在 public/art/（副檔名 .png），這裡的路徑不含副檔名，同時是 Phaser 的紋理鍵。
 * 來源與授權記錄在 docs/assets.md，檔案由 tools/build-art.py 產生。
 */
export const artSizes = {
  /** 地塊的菱形，對齊 TILE（64×32）。 */
  tile: { width: 64, height: 32 },
  /** 建築方塊：頂面菱形加左右兩面，底面菱形的中心在 (32, 48)。 */
  block: { width: 64, height: 64, baseCenterY: 48 },
  /** 角色、怪物、道具與技能圖示都是 32×32，腳底大約在第 28 列。 */
  sprite: { width: 32, height: 32, feetY: 28 },
} as const

/** 每種地形的地塊變體（依格子座標挑，避免大片重複）；建築是方塊，畫在地面之上。 */
export const terrainArt = {
  grass: ['terrain/grass-0', 'terrain/grass-1', 'terrain/grass-2'],
  road: ['terrain/road-0', 'terrain/road-1', 'terrain/road-2'],
  stone: ['terrain/stone-0', 'terrain/stone-1', 'terrain/stone-2'],
  water: ['terrain/water-0', 'terrain/water-1'],
  building: ['terrain/building-0', 'terrain/building-1'],
} as const satisfies Readonly<Record<Terrain, readonly string[]>>

export const playerArt = 'actors/player'

export const npcArt = {
  merchant: 'actors/merchant',
  storekeeper: 'actors/storekeeper',
  guard: 'actors/guard',
} as const satisfies Readonly<Record<NpcRole, string>>

/** 怪物種類 id（src/data/monsters.ts）對到的圖。 */
export const monsterArt: Readonly<Record<string, string>> = {
  'ash-beetle': 'monsters/ash-beetle',
  'ember-moth': 'monsters/ember-moth',
  'ash-wolf': 'monsters/ash-wolf',
  'cinder-spitter': 'monsters/cinder-spitter',
  'cinder-boar': 'monsters/cinder-boar',
  'magma-imp': 'monsters/magma-imp',
  'slag-golem': 'monsters/slag-golem',
}

/** 道具 id（src/data/items.ts）對到的圖示：地上的掉落物、快捷欄與各視窗共用。 */
export const itemArt: Readonly<Record<string, string>> = {
  'ash-shell': 'items/ash-shell',
  'moth-dust': 'items/moth-dust',
  'wolf-pelt': 'items/wolf-pelt',
  'boar-tusk': 'items/boar-tusk',
  'imp-horn': 'items/imp-horn',
  'golem-core': 'items/golem-core',
  'rusty-sword': 'items/rusty-sword',
  'veil-fang': 'items/veil-fang',
  'iron-sword': 'items/iron-sword',
  'wolf-fang': 'items/wolf-fang',
  'cinder-blade': 'items/cinder-blade',
  'magma-axe': 'items/magma-axe',
  'slag-maul': 'items/slag-maul',
  'leather-vest': 'items/leather-vest',
  'carapace-vest': 'items/carapace-vest',
  'scale-armor': 'items/scale-armor',
  'charred-hide': 'items/charred-hide',
  'slag-mail': 'items/slag-mail',
  'ember-plate': 'items/ember-plate',
  'ash-bow': 'items/ash-bow',
  'ember-staff': 'items/ember-staff',
  'twin-daggers': 'items/twin-daggers',
  'wooden-buckler': 'items/wooden-buckler',
  'iron-kite-shield': 'items/iron-kite-shield',
  'leather-cap': 'items/leather-cap',
  'iron-helm': 'items/iron-helm',
  'cloth-gloves': 'items/cloth-gloves',
  'chain-gauntlets': 'items/chain-gauntlets',
  'leather-boots': 'items/leather-boots',
  'iron-greaves': 'items/iron-greaves',
  'ash-cloak': 'items/ash-cloak',
  'ember-mantle': 'items/ember-mantle',
  'bone-charm': 'items/bone-charm',
  'ember-pendant': 'items/ember-pendant',
  'copper-ring': 'items/copper-ring',
  'ash-signet': 'items/ash-signet',
  'ash-arrow': 'items/ash-arrow',
  'hardened-arrow': 'items/hardened-arrow',
  'clinging-arrow': 'items/clinging-arrow',
  'hp-potion': 'items/hp-potion',
  'greater-hp-potion': 'items/greater-hp-potion',
  'mp-potion': 'items/mp-potion',
  'return-scroll': 'items/return-scroll',
  'attribute-reset': 'items/attribute-reset',
  'ember-essence': 'items/ember-essence',
  'weapon-enhance-scroll': 'items/weapon-enhance-scroll',
  'armor-enhance-scroll': 'items/armor-enhance-scroll',
  'blaze-weapon-scroll': 'items/blaze-weapon-scroll',
  'blaze-armor-scroll': 'items/blaze-armor-scroll',
  'book-battle-fervor': 'items/book-battle-fervor',
  'moth-bow': 'items/moth-bow',
  'cinder-twig': 'items/cinder-twig',
  'moth-knives': 'items/moth-knives',
  'fang-bow': 'items/fang-bow',
  'wolf-bone-staff': 'items/wolf-bone-staff',
  'fang-knives': 'items/fang-knives',
  'slag-bow': 'items/slag-bow',
  'ember-scepter': 'items/ember-scepter',
  'slag-knives': 'items/slag-knives',
  'ash-weave-robe': 'items/ash-weave-robe',
  'ember-silk-robe': 'items/ember-silk-robe',
  'greater-mp-potion': 'items/greater-mp-potion',
  'book-ember-sight': 'items/book-ember-sight',
  'book-ash-stride': 'items/book-ash-stride',
  'book-fireball': 'items/book-fireball',
  'book-lull': 'items/book-lull',
  'book-envenom': 'items/book-envenom',
  'book-shadow-step': 'items/book-shadow-step',
  'book-hearth-quake': 'items/book-hearth-quake',
  'book-hearth-wall': 'items/book-hearth-wall',
  'book-undying-ember': 'items/book-undying-ember',
  'book-multishot': 'items/book-multishot',
  'book-pierce-shot': 'items/book-pierce-shot',
  'book-blood-for-mana': 'items/book-blood-for-mana',
  'book-frostbind': 'items/book-frostbind',
  'book-ward-of-ash': 'items/book-ward-of-ash',
  'book-hush': 'items/book-hush',
  'book-smoke-shroud': 'items/book-smoke-shroud',
  'book-firestorm': 'items/book-firestorm',
  'book-ember-surge': 'items/book-ember-surge',
  'book-twin-fang': 'items/book-twin-fang',
  'book-desperation': 'items/book-desperation',
  'book-riposte-stance': 'items/book-riposte-stance',
  'book-arrow-rain': 'items/book-arrow-rain',
  'book-ember-fall': 'items/book-ember-fall',
  'book-blood-strike': 'items/book-blood-strike',
}

/** 金幣不是道具表裡的道具，圖另外列。 */
export const goldArt = 'items/gold'

/** 技能 id（src/data/skills.ts）對到的圖示。 */
export const skillArt: Readonly<Record<string, string>> = {
  'flame-strike': 'skills/flame-strike',
  'battle-fervor': 'skills/battle-fervor',
  'ash-ward': 'skills/ash-ward',
  'hearth-quake': 'skills/hearth-quake',
  'hearth-wall': 'skills/hearth-wall',
  'undying-ember': 'skills/undying-ember',
  'riposte-stance': 'skills/riposte-stance',
  'precise-shot': 'skills/precise-shot',
  'cinder-arrow': 'skills/cinder-arrow',
  'ember-sight': 'skills/ember-sight',
  'ash-stride': 'skills/ash-stride',
  'multishot': 'skills/multishot',
  'pierce-shot': 'skills/pierce-shot',
  'blood-for-mana': 'skills/blood-for-mana',
  'arrow-rain': 'skills/arrow-rain',
  'firebolt': 'skills/firebolt',
  'mend': 'skills/mend',
  'fireball': 'skills/fireball',
  'lull': 'skills/lull',
  'frostbind': 'skills/frostbind',
  'ward-of-ash': 'skills/ward-of-ash',
  'hush': 'skills/hush',
  'smoke-shroud': 'skills/smoke-shroud',
  'firestorm': 'skills/firestorm',
  'ember-fall': 'skills/ember-fall',
  'smoke-veil': 'skills/smoke-veil',
  'ambush': 'skills/ambush',
  'envenom': 'skills/envenom',
  'shadow-step': 'skills/shadow-step',
  'ember-surge': 'skills/ember-surge',
  'twin-fang': 'skills/twin-fang',
  'desperation': 'skills/desperation',
  'blood-strike': 'skills/blood-strike',
}
