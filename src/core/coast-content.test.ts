import { entryChance } from './loot'
import { rateRules } from '../data/rates'
import { items } from '../data/items'
import { collect, collectUntil, createGameWithCharacter, scriptedRandom } from './test-support'
import { lairWorld } from './test-worlds'
import { expect, it } from 'vitest'
import { monsterKinds } from '../data/monsters'
import { classes } from '../data/classes'

it('鹽風灘先遇被動螺和撲近的鷗，深處有牽制近戰的蟹和遠攻施法的鰩', () => {
  expect(monsterKinds['salt-snail']).toMatchObject({ behaviour: 'passive', sightRange: 0 })
  expect(monsterKinds['surf-gull']).toMatchObject({ behaviour: 'aggressive' })
  expect(monsterKinds['surf-gull'].range ?? 1).toBe(1)
  expect(monsterKinds['wick-crab'].spells?.[0].skill.effect).toMatchObject({ kind: 'status', status: 'slow' })
  expect(monsterKinds['lantern-ray'].range).toBeGreaterThan(1)
  expect(monsterKinds['lantern-ray'].spells?.[0].skill).toMatchObject({ spell: true, effect: { kind: 'magic-damage' } })
  expect(monsterKinds['shore-plover']).toMatchObject({ tame: true, behaviour: 'passive', reputation: -300 })
})

function startWarning(kind: string, castMs: number) {
  const boss = monsterKinds[kind]
  expect(boss?.boss).toBeDefined()
  const game = createGameWithCharacter(lairWorld(), { monsterKinds: { boss: { ...boss, loot: undefined } }, random: scriptedRandom(0), learned: ['hush'] })
  game.dispatch({ type: 'attack', monsterId: 1 })
  const events = collectUntil(game, found => found.some(event => event.type === 'monster-spell-started'))
  expect(events.find(event => event.type === 'monster-spell-started')).toMatchObject({
    castMs, shape: { kind: 'self-circle', radius: 3 },
  })
  return game
}

it.each([['shell-king', 2400], ['last-watchman', 2000]] as const)('%s 預警三格 %i 毫秒，沉默可以打斷', (kind, castMs) => {
  const game = startWarning(kind, castMs)
  game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'hush' } })
  expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })
  expect(collect(game, 2500).some(event => event.type === 'monster-spell')).toBe(false)
  expect(game.snapshot().monsters[0].casting).toBeNull()
})

it.each([
  { itemId: 'salt-glass', chance: 0.24, kinds: ['lantern-ray', 'salt-snail', 'surf-gull', 'wick-crab'] },
  { itemId: 'old-lens', chance: 0.25, kinds: ['backlit-guard', 'beacon-hound', 'flameless-keeper', 'mirror-moth'] },
])('$itemId 只由當區四種一般怪掉落，預設倍率機率為 $chance', ({ itemId, chance, kinds }) => {
  const sources = Object.entries(monsterKinds).flatMap(([id, monster]) =>
    (monster.loot?.entries ?? []).filter(entry => entry.itemId === itemId).map(entry => {
      expect(entryChance(items, entry) * rateRules.defaults.drop, id).toBeCloseTo(chance, 8)
      return id
    }))
  expect(sources.sort()).toEqual(kinds)
})

it.each([
  { set: '鹽晶', deep: ['wick-crab', 'lantern-ray'], shallow: ['salt-snail', 'surf-gull'], boss: 'shell-king' },
  { set: '纜鋼', deep: ['pitch-burner', 'drowned-sailor'], shallow: ['hook-raider', 'pier-arbalist'], boss: 'severed-captain' },
  { set: '閘銅', deep: ['tide-caller', 'gear-guard'], shallow: ['moss-lizard', 'whistle-conch'], boss: 'valve-colossus' },
  { set: '鏡銀', deep: ['backlit-guard', 'flameless-keeper'], shallow: ['beacon-hound', 'mirror-moth'], boss: 'last-watchman' },
])('$set 裝在深處能集齊十四件稀有裝，首領有全職適用的史詩防具', ({ deep, shallow, boss }) => {
  const gear = (kind: string, rarity: 'rare' | 'epic') => (monsterKinds[kind].loot?.entries ?? [])
    .map(entry => items[entry.itemId])
    .filter(item => (item?.kind === 'weapon' || item?.kind === 'armor') && item.rarity === rarity)
  for (const id of deep) {
    expect(new Set(gear(id, 'rare')).size).toBe(14)
  }
  for (const id of [...deep, ...shallow]) {
    expect(gear(id, 'epic')).toEqual([])
  }
  const epic = gear(boss, 'epic')
  expect(epic.filter(item => item.kind === 'armor').map(item => item.armorMaterial).sort()).toEqual(['heavy', 'light'])
  const weapons = epic.filter(item => item.kind === 'weapon').map(item => item.weaponType)
  expect(new Set(weapons).size).toBe(boss === 'last-watchman' ? 7 : 3)
  for (const def of Object.values(classes)) {
    expect(def.armorMaterials).toContain('light')
    if (boss === 'last-watchman') expect(weapons.some(type => def.weaponTypes.includes(type!)), def.name).toBe(true)
  }
})

it('鹽風灘讓近戰先換巨劍和手套，弓與法杖到進船塢時換上', () => {
  expect(items['shoal-greatsword']).toMatchObject({ minLevel: 53, bonuses: { weaponAttack: 56 } })
  expect(items['shoal-gloves']).toMatchObject({ minLevel: 52, bonuses: { meleeDamage: 6 } })
  expect(items['shoal-bow'].minLevel).toBe(55)
  expect(items['shoal-staff'].minLevel).toBe(55)
  expect(monsterKinds['salt-snail']).toMatchObject({ defense: 1, respawnMs: 185000 })
})

it('折桅船塢由弩手遠射、焦油匠逼人離開預警圈、船長蓄力 2.2 秒', () => {
  expect(monsterKinds['pier-arbalist']?.range).toBeGreaterThanOrEqual(5)
  expect(monsterKinds['pitch-burner'].spells?.[0].skill.shape?.kind).toBe('target-circle')
  expect(monsterKinds['pitch-burner'].spells?.[0].skill.castMs).toBeGreaterThan(0)
  expect(monsterKinds['severed-captain'].spells?.[0].skill).toMatchObject({ castMs: 2200, shape: { kind: 'self-circle', radius: 3 } })
})

it('水道只有銅哨螺施加緩速，引潮師隔岸施法，巨像蓄力兩秒', () => {
  expect(monsterKinds['tide-caller']?.range).toBeGreaterThanOrEqual(5)
  expect(monsterKinds['tide-caller'].spells?.[0].skill).toMatchObject({ spell: true, effect: { kind: 'magic-damage' } })
  const statuses = ['moss-lizard', 'whistle-conch', 'tide-caller', 'gear-guard'].flatMap(id =>
    monsterKinds[id].spells?.flatMap(({ skill }) => skill.effect.kind === 'status' ? [[id, skill.effect.status]] : []) ?? [])
  expect(statuses).toEqual([['whistle-conch', 'slow']])
  expect(monsterKinds['valve-colossus'].spells?.[0].skill).toMatchObject({ castMs: 2000, shape: { kind: 'self-circle', radius: 3 } })
})

it('守夜人熄光前退到三格外能躲掉傷害', () => {
  const game = startWarning('last-watchman', 2000)
  game.dispatch({ type: 'move', to: { x: 1, y: 0 } })
  expect(collect(game, 2100).find(event => event.type === 'monster-spell')).toMatchObject({ targets: [] })
})

it('回燈塔有追近的犬、隔井施法的蛾、近身重擊的侍衛與遠攻司鏡，四怪守在各自哨點', () => {
  const ids = ['beacon-hound', 'mirror-moth', 'backlit-guard', 'flameless-keeper']
  expect(ids.map(id => monsterKinds[id]?.sightRange)).toEqual([3, 4, 2, 4])
  for (const id of ids) expect(monsterKinds[id].idlePatrol, id).toBe(false)
  expect(monsterKinds['beacon-hound'].moveSpeed).toBeGreaterThan(monsterKinds['backlit-guard'].moveSpeed)
  expect(monsterKinds['mirror-moth'].spells?.[0].skill).toMatchObject({ spell: true, range: 4 })
  expect(monsterKinds['backlit-guard'].spells?.[0].skill.effect.kind).toBe('strike')
  expect(monsterKinds['flameless-keeper'].spells?.[0].skill).toMatchObject({ spell: true, effect: { kind: 'magic-damage' } })
})
