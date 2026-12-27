import type { Items } from './items'

function gearSet(zone: string, material: string, boss: string, level: number, tier: 0 | 1 | 2 | 3): Items {
  const weapon = { kind: 'weapon', slot: 'weapon', rarity: 'rare', price: 16000 + tier * 2000, minLevel: level + 4 } as const
  const armor = { kind: 'armor', armorMaterial: 'light', rarity: 'rare', price: 15000 + tier * 2000, minLevel: level + 3 } as const
  const body = { ...armor, slot: 'body', minLevel: level + 4 } as const
  const epic = { rarity: 'epic', price: 38000 + tier * 5000, minLevel: level + 4 } as const
  const attack = tier * 4
  const defense = tier * 2
  // 各區三至五級內錯開換裝，不讓同一職業的五個欄位全在封頂才開放。
  const bowLevel = [55, 60, 63, 69][tier]
  const staffLevel = [55, 60, 64, 70][tier]
  const lampstaffLevel = [53, 60, 63, 70][tier]
  const hoodLevel = [53, 59, 64, 68][tier]
  const tower = zone === 'tower'
  return {
    [zone + '-sword']: { ...weapon, name: material + '長劍', weaponType: 'one-handed-blade', weight: 6, bonuses: { weaponAttack: tower ? 60 : 44 + attack, weaponHit: 4 } },
    [zone + '-greatsword']: { ...weapon, minLevel: level + 3, name: material + '巨劍', weaponType: 'two-handed-blade', weight: 8, bonuses: { weaponAttack: [56, 58, 62, 68][tier], weaponHit: 3 } },
    [zone + '-mace']: { ...weapon, name: material + '重錘', weaponType: 'blunt', weight: 9, bonuses: { weaponAttack: 54 + attack, weaponHit: 2 } },
    [zone + '-bow']: { ...weapon, minLevel: bowLevel, name: material + '長弓', weaponType: 'bow', weight: 5, bonuses: { weaponAttack: 71 + tier * 12, weaponHit: 9 } },
    [zone + '-staff']: { ...weapon, minLevel: staffLevel, name: material + '法杖', weaponType: 'staff', weight: 5, bonuses: { weaponAttack: 7, magicDamage: 170 + tier * 18, mpRegen: 7 } },
    [zone + '-daggers']: { ...weapon, minLevel: level + 2, name: material + '雙刃', weaponType: 'dual-daggers', weight: 4, bonuses: { weaponAttack: 38 + attack, weaponHit: 9, attackSpeed: 6 } },
    [zone + '-whirl']: { ...weapon, minLevel: tower ? 70 : level + 2, name: material + '迴旋刃', weaponType: 'whirl-blade', weight: 4, bonuses: { weaponAttack: 38 + attack, weaponHit: 9 } },
    [zone + '-lampstaff']: { ...weapon, minLevel: lampstaffLevel, name: material + '燈杖', weaponType: 'lamp-staff', weight: 4, bonuses: { weaponAttack: [48, 57, 65, 71][tier], mpRegen: 7, healBonus: 18 + tier * 2 } },
    [zone + '-hood']: { ...armor, minLevel: hoodLevel, name: material + '兜帽', slot: 'head', weight: 1, bonuses: { defense: 23 + defense, magicResist: 3 } },
    [zone + '-gloves']: { ...armor, minLevel: level + 2, name: material + '手套', slot: 'hands', weight: 2, bonuses: { defense: 18 + defense, meleeHit: 5, meleeDamage: 6 } },
    [zone + '-boots']: { ...armor, minLevel: tower ? 69 : armor.minLevel, name: material + '長靴', slot: 'feet', weight: 2, bonuses: { defense: 24 + defense, moveSpeed: 33 } },
    [zone + '-robe']: { ...body, minLevel: tower ? 68 : body.minLevel, name: material + '絲袍', weight: 4, bonuses: { defense: 31 + defense, magicResist: 6, mpRegen: 4 } },
    [zone + '-mail']: { ...body, minLevel: tower ? 68 : body.minLevel, name: material + '鎖甲', armorMaterial: 'medium', weight: 9, bonuses: { defense: 39 + defense, dodge: 2 } },
    [zone + '-plate']: { ...body, name: material + '板甲', armorMaterial: 'heavy', weight: 13, bonuses: { defense: 43 + defense, dodge: 2 } },
    [zone + '-epic-mace']: { ...weapon, ...epic, name: boss + '權錘', weaponType: 'blunt', weight: 10, bonuses: { weaponAttack: 62 + attack, weaponHit: 7 } },
    [zone + '-epic-plate']: { ...body, ...epic, name: boss + '戰甲', armorMaterial: 'heavy', weight: 14, bonuses: { defense: 47 + defense, dodge: 4 } },
  }
}

const relic = (minLevel: number, price: number) => ({ rarity: 'epic', minLevel, price } as const)
const shell = relic(54, 38_000)
const captain = relic(59, 43_000)
const valve = relic(64, 48_000)
const beacon = relic(70, 53_000)
const weapon = { kind: 'weapon', slot: 'weapon' } as const
const light = { kind: 'armor', armorMaterial: 'light' } as const

export const coastGear: Items = {
  ...gearSet('shoal', '鹽晶', '寄殼王', 50, 0),
  ...gearSet('dock', '纜鋼', '斷纜船長', 55, 1),
  ...gearSet('sluice', '閘銅', '閘心巨像', 60, 2),
  ...gearSet('tower', '鏡銀', '守夜人', 65, 3),

  'shoal-epic-crown': { ...shell, ...light, name: '珠潮冠', slot: 'head', weight: 1, bonuses: { defense: 24, magicResist: 7, hpMax: 45 } },
  'shoal-epic-bow': { ...shell, ...weapon, name: '珊瑚枝弓', weaponType: 'bow', weight: 5, bonuses: { weaponAttack: 79, weaponHit: 11 } },
  'shoal-epic-staff': { ...shell, ...weapon, name: '夜明珠杖', weaponType: 'staff', weight: 5, bonuses: { weaponAttack: 8, magicDamage: 182, mpRegen: 8 } },

  'dock-epic-mantle': { ...captain, ...light, name: '船長的星圖披風', slot: 'cloak', weight: 2, bonuses: { defense: 9, magicResist: 7, hpMax: 65 } },
  'dock-epic-daggers': { ...captain, ...weapon, name: '斷纜雙匕', weaponType: 'dual-daggers', weight: 4, bonuses: { weaponAttack: 45, weaponHit: 11, attackSpeed: 8 } },
  'dock-epic-whirl': { ...captain, ...weapon, name: '沉錨迴刃', weaponType: 'whirl-blade', weight: 4, bonuses: { weaponAttack: 45, weaponHit: 11, attackSpeed: 4 } },

  'sluice-epic-gloves': { ...valve, ...light, name: '水閘機巧手', slot: 'hands', weight: 2, bonuses: { defense: 23, meleeHit: 6, meleeDamage: 7, rangedHit: 4 } },
  'sluice-epic-lampstaff': { ...valve, ...weapon, name: '潮心燈杖', weaponType: 'lamp-staff', weight: 4, bonuses: { weaponAttack: 69, mpRegen: 9, healBonus: 24 } },
  'sluice-epic-greatsword': { ...valve, ...weapon, name: '破閘巨劍', weaponType: 'two-handed-blade', weight: 9, bonuses: { weaponAttack: 66, weaponHit: 7 } },

  'tower-epic-boots': { ...beacon, ...light, name: '守夜人的巡燈靴', slot: 'feet', weight: 2, bonuses: { defense: 34, moveSpeed: 36, dodge: 3 } },
  'tower-epic-sword': { ...beacon, ...weapon, name: '破曉長劍', weaponType: 'one-handed-blade', weight: 6, bonuses: { weaponAttack: 69, weaponHit: 9, attackSpeed: 6 } },
  'tower-epic-bow': { ...beacon, ...weapon, name: '望海長弓', weaponType: 'bow', weight: 5, bonuses: { weaponAttack: 118, weaponHit: 12 } },
  'tower-epic-staff': { ...beacon, ...weapon, name: '晨星鏡杖', weaponType: 'staff', weight: 5, bonuses: { weaponAttack: 10, magicDamage: 246, mpRegen: 9 } },
  'tower-epic-daggers': { ...beacon, ...weapon, name: '薄明雙刃', weaponType: 'dual-daggers', weight: 4, bonuses: { weaponAttack: 57, weaponHit: 12, attackSpeed: 9 } },
  'tower-epic-whirl': { ...beacon, ...weapon, name: '赤曜迴旋刃', weaponType: 'whirl-blade', weight: 4, bonuses: { weaponAttack: 57, weaponHit: 12, attackSpeed: 5 } },
  'tower-epic-lampstaff': { ...beacon, ...weapon, name: '歸航燈杖', weaponType: 'lamp-staff', weight: 4, bonuses: { weaponAttack: 80, mpRegen: 10, healBonus: 28 } },
}
