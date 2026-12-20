import { coastGear } from './coast-gear'
import { rarityRules, type LootTable } from './loot'
import { bossImmunities } from './status'
import type { BossMonsterKind, MonsterKinds } from './monsters'

const scrolls = ['weapon-enhance-scroll', 'armor-enhance-scroll', 'blaze-weapon-scroll', 'blaze-armor-scroll']
const supplies = (ratio: number) => [
  { itemId: 'superior-hp-potion', ratio: 1.5 },
  { itemId: 'superior-mp-potion', ratio: 1.2 },
  ...scrolls.map(itemId => ({ itemId, ratio })),
]

const gearDrops = (zone: string, rarity: 'rare' | 'epic', ratio: number) =>
  Object.keys(coastGear).filter(id => id.startsWith(zone + '-') && coastGear[id].rarity === rarity).map(itemId => ({ itemId, ratio }))

function coastLoot(zone: string, min: number, max: number, ratio: number, material: string): LootTable {
  return {
    entries: [
      ...gearDrops(zone, 'rare', ratio),
      ...(zone === 'shoal' ? [{ itemId: 'salt-glass', ratio: 0.08 / rarityRules.common.baseChance }] : []),
      ...(zone === 'tower' ? [{ itemId: 'old-lens', ratio: 1 / 12 / rarityRules.common.baseChance }] : []),
      ...supplies(0.6),
      { itemId: material, ratio: 0.5 },
    ],
    gold: { min, max, chance: 1 },
  }
}

const shoal = {
  behaviour: 'aggressive', sightRange: 3, leashRange: 10, respawnMs: 185_000,
  hit: 64, dodge: 8, magicResist: 25, reputation: 11,
} as const

const dock = { ...shoal, hit: 66, reputation: 12, idlePatrol: false } as const

const sluice = { ...shoal, hit: 68, reputation: 13, sightRange: 2, idlePatrol: false } as const

const tower = { ...shoal, hit: 70, reputation: 14, idlePatrol: false, respawnMs: 150_000 } as const

function coastBoss(zone: string, name: string, minutes: number, maxHp: number, attack: number, exp: number,
  spellName: string, description: string, castMs: number, power: number): BossMonsterKind {
  return {
    name, behaviour: 'passive', sightRange: 0,
    maxHp, attack, defense: 16, hit: 70, dodge: 8, magicResist: 30,
    exp, reputation: 180, moveSpeed: 3, attackIntervalMs: 2700,
    loot: {
      boss: true,
      entries: [...gearDrops(zone, 'epic', zone === 'tower' ? 0.65 : 1.15), ...supplies(1.5), { itemId: 'transform-scroll-4', ratio: 1.5 }],
      gold: { min: 24_000, max: 34_000, chance: 1 },
    },
    boss: { respawnMs: minutes * 60_000, leashRange: 24, seesThroughStealth: true, statusImmune: bossImmunities },
    spells: [{
      skill: { name: spellName, description, mpCost: 0, cooldownMs: 0, castMs, spell: true, shape: { kind: 'self-circle', radius: 3, maxTargets: 4 }, effect: { kind: 'magic-damage', power } },
      chance: 0.5, cooldownMs: 15_000,
    }],
  }
}

export const coastMonsterKinds: MonsterKinds = {
  'salt-snail': {
    ...shoal, name: '背鹽螺', behaviour: 'passive', sightRange: 0,
    maxHp: 2050, attack: 100, defense: 1, moveSpeed: 2, attackIntervalMs: 3200, exp: 210000,
    loot: coastLoot('shoal', 1600, 2200, 1.75, 'brine-shell'),
  },
  'surf-gull': {
    ...shoal, name: '逐浪鷗', idlePatrol: false,
    maxHp: 2100, attack: 96, defense: 2, moveSpeed: 4.5, attackIntervalMs: 2600, exp: 214000,
    loot: coastLoot('shoal', 1650, 2250, 1.75, 'ray-fin'),
  },
  'wick-crab': {
    ...shoal, name: '引火蟹', sightRange: 2, idlePatrol: false,
    maxHp: 2320, attack: 112, defense: 3, moveSpeed: 3, attackIntervalMs: 3000, exp: 226000,
    loot: coastLoot('shoal', 1800, 2450, 1.95, 'brine-shell'),
    spells: [{
      skill: { name: '纏足鉗', description: '蟹鉗夾住腳踝，短暫降低移動速度', mpCost: 0, cooldownMs: 0, range: 1, effect: { kind: 'status', status: 'slow', target: 'enemy', durationMs: 4000, strength: 30, successPercent: 75 } },
      chance: 0.4, cooldownMs: 10_000,
    }],
  },
  'lantern-ray': {
    ...shoal, name: '浮燈鰩', sightRange: 4, idlePatrol: false,
    maxHp: 2220, attack: 92, defense: 2, moveSpeed: 3, attackIntervalMs: 3200, exp: 220000,
    loot: coastLoot('shoal', 1750, 2400, 1.95, 'ray-fin'), range: 5,
    spells: [{
      skill: { name: '浮燈閃', description: '鰩尾的燈火隔水射向目標', mpCost: 0, cooldownMs: 0, range: 6, spell: true, effect: { kind: 'magic-damage', power: 110 } },
      opening: true, chance: 0.6, cooldownMs: 9000,
    }],
  },
  'shell-king': coastBoss('shoal', '寄殼王', 16, 15_000, 138, 1_350_000,
    '寄殼浪圈', '寄殼王縮進殼中，2.4 秒後浪圈炸開。退到三格外或用沉默打斷', 2400, 190),
  'shore-plover': {
    name: '鹽灘小鴴', tame: true, behaviour: 'passive', reputation: -300,
    maxHp: 80, attack: 3, defense: 1, hit: 10, dodge: 5, magicResist: 0, attackIntervalMs: 2500,
    loot: { entries: [], gold: { min: 20, max: 35, chance: 1 } },
    exp: 1, moveSpeed: 4, sightRange: 0, leashRange: 8, respawnMs: 45_000,
  },
  'hook-raider': {
    ...dock, name: '索鉤手',
    maxHp: 2330, attack: 110, defense: 3, moveSpeed: 4, attackIntervalMs: 2700, exp: 250000,
    loot: coastLoot('dock', 1900, 2560, 1.75, 'tar-rope'),
  },
  'pier-arbalist': {
    ...dock, name: '舊港弩手', range: 5, sightRange: 4,
    maxHp: 2380, attack: 104, defense: 2, moveSpeed: 3, attackIntervalMs: 3100, exp: 256000,
    loot: coastLoot('dock', 1950, 2650, 1.75, 'hull-rivet'),
  },
  'pitch-burner': {
    ...dock, name: '焦油匠', sightRange: 2,
    maxHp: 2450, attack: 113, defense: 3, moveSpeed: 3, attackIntervalMs: 3000, exp: 267000,
    loot: coastLoot('dock', 2050, 2800, 1.95, 'tar-rope'),
    spells: [{
      skill: { name: '火油罐', description: '焦油匠拋出火油罐，1.6 秒後在落點周圍一格炸開', mpCost: 0, cooldownMs: 0, castMs: 1600, range: 5, spell: true, shape: { kind: 'target-circle', radius: 1, maxTargets: 3 }, effect: { kind: 'magic-damage', power: 125 } },
      opening: true, chance: 0.5, cooldownMs: 12_000,
    }],
  },
  'drowned-sailor': {
    ...dock, name: '沉甲水手',
    maxHp: 2530, attack: 124, defense: 5, moveSpeed: 2.5, attackIntervalMs: 3200, exp: 273000,
    loot: coastLoot('dock', 2100, 2890, 1.95, 'hull-rivet'),
  },
  'severed-captain': coastBoss('dock', '斷纜船長', 17, 16_000, 149, 1_500_000,
    '斷錨鎖鏈', '船長提起斷錨，2.2 秒後鎖鏈橫掃三格。退開或用沉默打斷', 2200, 210),
  'dock-otter': {
    name: '船塢水獺', tame: true, behaviour: 'passive', reputation: -300,
    maxHp: 100, attack: 4, defense: 2, hit: 12, dodge: 5, magicResist: 0, attackIntervalMs: 2500,
    loot: { entries: [], gold: { min: 25, max: 40, chance: 1 } },
    exp: 1, moveSpeed: 4, sightRange: 0, leashRange: 8, respawnMs: 45_000,
  },
  'moss-lizard': {
    ...sluice, name: '苔背蜥',
    maxHp: 2540, attack: 118, defense: 3, moveSpeed: 4, attackIntervalMs: 2700, exp: 340000,
    loot: coastLoot('sluice', 2250, 3020, 1.75, 'sluice-scale'),
  },
  'whistle-conch': {
    ...sluice, name: '銅哨螺',
    maxHp: 2600, attack: 112, defense: 5, moveSpeed: 2, attackIntervalMs: 3100, exp: 345000,
    loot: coastLoot('sluice', 2300, 3120, 1.75, 'valve-tooth'),
    spells: [{
      skill: { name: '銅哨低鳴', description: '低沉的螺音讓目標動作遲緩', mpCost: 0, cooldownMs: 0, range: 4, spell: true, effect: { kind: 'status', status: 'slow', target: 'enemy', durationMs: 4000, strength: 30, successPercent: 75 } },
      chance: 0.5, cooldownMs: 12_000,
    }],
  },
  'tide-caller': {
    ...sluice, name: '引潮師', range: 5,
    maxHp: 2650, attack: 116, defense: 4, moveSpeed: 3, attackIntervalMs: 3200, exp: 365000,
    loot: coastLoot('sluice', 2400, 3300, 1.95, 'sluice-scale'),
    spells: [{
      skill: { name: '逆潮箭', description: '引潮師將渠水凝成箭矢射向對岸', mpCost: 0, cooldownMs: 0, range: 5, spell: true, effect: { kind: 'magic-damage', power: 135 } },
      opening: true, chance: 0.6, cooldownMs: 9000,
    }],
  },
  'gear-guard': {
    ...sluice, name: '斷齒衛',
    maxHp: 2700, attack: 130, defense: 6, moveSpeed: 3, attackIntervalMs: 3000, exp: 372000,
    loot: coastLoot('sluice', 2500, 3400, 1.95, 'valve-tooth'),
  },
  'valve-colossus': coastBoss('sluice', '閘心巨像', 18, 17_000, 160, 1_950_000,
    '閘心噴流', '巨像胸口的閥輪反轉，2 秒後周圍三格噴發水柱。退開或用沉默打斷', 2000, 230),
  'beacon-hound': {
    ...tower, name: '巡燈犬',
    maxHp: 2710, attack: 125, defense: 3, moveSpeed: 4.5, attackIntervalMs: 2600, exp: 460000,
    loot: coastLoot('tower', 2700, 3550, 1.75, 'beacon-wick'),
  },
  'mirror-moth': {
    ...tower, name: '鏡翅蛾', sightRange: 4, range: 4,
    maxHp: 2760, attack: 119, defense: 3, moveSpeed: 3.5, attackIntervalMs: 3100, exp: 467000,
    loot: coastLoot('tower', 2800, 3700, 1.75, 'mirror-wing'),
    spells: [{
      skill: { name: '鏡翅折光', description: '鏡翅蛾將燈井的光折射向對岸', mpCost: 0, cooldownMs: 0, range: 4, spell: true, effect: { kind: 'magic-damage', power: 105 } },
      opening: true, chance: 0.6, cooldownMs: 9000,
    }],
  },
  'backlit-guard': {
    ...tower, name: '逆光侍衛', sightRange: 2,
    maxHp: 2860, attack: 128, defense: 5, moveSpeed: 3, attackIntervalMs: 3000, exp: 488000,
    loot: coastLoot('tower', 2950, 3950, 1.95, 'mirror-wing'),
    spells: [{
      skill: { name: '逆光斬', description: '侍衛迎著燈光斬向近身的敵人', mpCost: 0, cooldownMs: 0, range: 1, effect: { kind: 'strike', damageMultiplier: 1.25, hitBonus: 10 } },
      chance: 0.4, cooldownMs: 9000,
    }],
  },
  'flameless-keeper': {
    ...tower, name: '無焰司鏡', sightRange: 4, range: 4,
    maxHp: 2940, attack: 126, defense: 6, moveSpeed: 3, attackIntervalMs: 3200, exp: 493000,
    loot: coastLoot('tower', 3050, 4100, 1.95, 'beacon-wick'),
    spells: [{
      skill: { name: '無焰光束', description: '司鏡聚攏殘光，一秒後向目標射出光束', mpCost: 0, cooldownMs: 0, castMs: 1000, range: 4, spell: true, effect: { kind: 'magic-damage', power: 120 } },
      opening: true, chance: 0.5, cooldownMs: 10_000,
    }],
  },
  'last-watchman': coastBoss('tower', '最後的守夜人', 19, 18_400, 155, 2_550_000,
    '熄光', '舊燈座上的光芒收攏，2 秒後熄滅周圍三格的燈火。退開或用沉默打斷', 2000, 250),
}
