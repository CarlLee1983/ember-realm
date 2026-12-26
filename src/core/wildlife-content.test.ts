import { huntingSpecialties } from '../data/hunting-specialties'
import { items } from '../data/items'
import { chebyshev } from './sight'
import { entryChance } from './loot'
import { expect, it } from 'vitest'
import { monsterKinds } from '../data/monsters'
import { rateRules } from '../data/rates'
import { scaledExp } from './rates'
import { world } from '../data/world'
import { trainingZones } from '../data/zones'

it('原八區的地城有二十二種、後四區各有十七種獨有生物，其餘各有十六種（含首領與溫馴生物）', () => {
  const roster = trainingZones.slice(0, 8).flatMap(zone => {
    const kinds = [...zone.shallow, ...zone.deep, ...zone.tame, zone.boss]
    const count = zone.id === 'dungeon' ? 22 : ['dead-mine', 'grey-marsh', 'scorch-canyon', 'dim-temple'].includes(zone.id) ? 17 : 16
    expect(kinds, zone.name).toHaveLength(count)
    return kinds
  })
  expect(new Set(roster).size).toBe(138)
  expect(new Set(roster.map(id => monsterKinds[id]!.name)).size).toBe(138)
})

it('引燈港各區有四種一般怪與首領，一般區另有溫馴生物，所有區域物種不重複或遺漏', () => {
  for (const zone of trainingZones.slice(8)) {
    expect(zone.shallow, zone.name).toHaveLength(2)
    expect(zone.deep, zone.name).toHaveLength(2)
    expect(zone.tame, zone.name).toHaveLength(zone.deathGrade === 'normal' ? 1 : 0)
  }
  const roster = trainingZones.flatMap(zone => [...zone.shallow, ...zone.deep, ...zone.tame, zone.boss])
  expect(roster.sort()).toEqual(Object.keys(monsterKinds).sort())
  expect(new Set(roster.map(id => monsterKinds[id].name)).size).toBe(roster.length)
})

it('經由任一切換點進入練功地圖，落腳格都在主動怪初始視野之外', () => {
  for (const source of Object.values(world.maps)) {
    for (const { to, arrival } of source.portals) {
      for (const { kind, at } of world.maps[to]!.monsterSpawns) {
        const monster = monsterKinds[kind]!
        if (monster.behaviour !== 'aggressive') continue
        // 會巡邏的主動怪照巡邏守線的格距算；站定的（idlePatrol: false）照核心索敵的直線距離算。
        const [dx, dy] = [Math.abs(arrival.x - at.x), Math.abs(arrival.y - at.y)]
        const distance = monster.boss || monster.idlePatrol !== false ? Math.max(dx, dy) : Math.hypot(dx, dy)
        expect(distance, to + ' ' + kind).toBeGreaterThan(monster.sightRange)
      }
    }
  }
})

it.each(['tallow-shade', 'salt-mummy'])('地城淺處的 %s 掉落熔渣燈杖，保留另一欄迴旋刃', kind => {
  const drops = monsterKinds[kind]!.loot!.entries.map(entry => entry.itemId)
  expect(drops).toContain('slag-lampstaff')
  expect(drops).toContain('slag-whirl')
  expect(drops).not.toContain('slag-knives')
})

it('地城淺處也能掉落雙刃、燈杖與迴旋刃，深處保有較高掉率', () => {
  const dungeon = trainingZones.find(zone => zone.id === 'dungeon')!
  for (const weapon of ['slag-knives', 'slag-lampstaff', 'slag-whirl']) {
    const bestRatio = (kinds: readonly string[]) => Math.max(...kinds.map(id =>
      monsterKinds[id].loot?.entries.find(entry => entry.itemId === weapon)?.ratio ?? 0))
    expect(bestRatio(dungeon.shallow)).toBeGreaterThan(0)
    expect(bestRatio(dungeon.deep)).toBeGreaterThan(bestRatio(dungeon.shallow))
  }
})

it('最低倍率下新手擊殺每種一般怪都能獲得經驗', () => {
  const zone = trainingZones[0]
  for (const id of [...zone.shallow, ...zone.deep]) {
    expect(scaledExp(monsterKinds[id].exp, { ...rateRules.defaults, exp: rateRules.min }), id).toBeGreaterThan(0)
  }
})

it('鏽蝕荒原三種帶殼生物的魔防為 10，擊殺經驗維持原值', () => {
  for (const [id, base] of [['tin-scarab', 'rust-claw'], ['glass-scorpion', 'rust-claw'], ['jar-hermit', 'soot-bat']] as const) {
    const creature = monsterKinds[id]
    expect(creature.magicResist, id).toBe(10)
    expect(creature.exp, id).toBe(monsterKinds[base].exp)
  }
})

it('新手區一般怪保留材料、稀有武器與金幣，不掉生鏽短劍或皮背心', () => {
  const zone = trainingZones[0]
  for (const id of [...zone.shallow, ...zone.deep]) {
    const loot = monsterKinds[id].loot!
    const ids = loot.entries.map(entry => entry.itemId)
    expect(ids, id).not.toContain('rusty-sword')
    expect(ids, id).not.toContain('leather-vest')
    expect(ids, id).toContainEqual(expect.stringMatching(/^(ash-shell|moth-dust)$/))
    expect(loot.entries, id).toContainEqual({ itemId: 'veil-fang', ratio: 0.8 })
    expect(loot.gold?.chance, id).toBeGreaterThan(0)
  }
})

it('特產沿用原掉落表，不重複抽選。蛛偏防卷、蛇偏武卷，灰狼仍為一般掉率', () => {
  for (const [id, rewards] of Object.entries(huntingSpecialties)) {
    const monster = monsterKinds[id]!
    expect(monster.boss || monster.tame, id).toBeFalsy()
    for (const item of rewards) {
      const matches = monster.loot!.entries.filter(e => e.itemId === item)
      expect(matches, id + ' ' + item).toHaveLength(1)
      expect(entryChance(items, matches[0]!), id + ' ' + item).toBeCloseTo(item.endsWith('enhance-scroll') ? .075 : item.startsWith('book-') ? .01 : .015)
    }
  }
  const chance = (id: string, item: string) => entryChance(items, monsterKinds[id]!.loot!.entries.find(e => e.itemId === item)!)
  expect(chance('web-spinner', 'weapon-enhance-scroll')).toBeCloseTo(.03)
  expect(chance('fork-adder', 'armor-enhance-scroll')).toBeCloseTo(.03)
  expect(chance('ash-wolf', 'armor-enhance-scroll')).toBeCloseTo(.03)
})

it('墓廊的各種怪隻數固定，分群由 crypt.test.ts 驗', () => {
  const { monsterSpawns } = world.maps.crypt
  const counts = Object.fromEntries([...new Set(monsterSpawns.map(s => s.kind))].map(kind => [kind, monsterSpawns.filter(s => s.kind === kind).length]))
  expect(counts).toEqual({ 'salt-mummy': 16, 'tallow-shade': 16, 'kiln-ogre': 16, 'chain-warden': 14, riveter: 2, 'anvil-back': 2 })
})

it('骷髏與食人魔低閃避，有區域掉落但不搶化身獵物的卷軸；骷髏主動、約 35 秒重生、單隻收穫較少', () => {
  const sword = monsterKinds['rust-skeleton']
  const shield = monsterKinds['shield-skeleton']
  const bow = monsterKinds['bow-skeleton']
  const ogre = monsterKinds['kiln-ogre']
  for (const monster of [sword, shield, bow, ogre]) {
    const skeleton = monster !== ogre
    expect(monster.behaviour).toBe(skeleton ? 'aggressive' : 'passive')
    expect(monster.dodge).toBeLessThanOrEqual(6)
    expect(monster.respawnMs).toBe(skeleton ? 35_000 : 50_000)
    const drops = monster.loot!.entries.map(entry => entry.itemId)
    expect(drops).toContain(skeleton ? 'imp-horn' : 'golem-core')
    expect(drops).not.toContainEqual(expect.stringMatching(/^transform-scroll-/))
  }
  expect([sword.exp, shield.exp, bow.exp]).toEqual([5.4, 6.8, 5.4])
  expect([sword.range, shield.range, bow.range, ogre.range]).toEqual([1, 1, 3, 1])
  expect(shield.defense).toBeGreaterThan(sword.defense)
  expect(shield.moveSpeed).toBeLessThan(sword.moveSpeed)
  expect(bow.attackIntervalMs).toBeGreaterThan(sword.attackIntervalMs)
  expect(ogre.maxHp).toBeGreaterThan(2 * shield.maxHp)
  expect(ogre.attack).toBeGreaterThan(monsterKinds['slag-golem'].attack)
  expect(ogre.attackIntervalMs).toBeGreaterThan(monsterKinds['slag-golem'].attackIntervalMs)
})

it('地城四層生態分層：1F 骷髏與牢房怪、2F 蠻妖、3F 亡靈法系與食人魔重裝、4F 純深層精銳與首領', () => {
  const dungeonZone = trainingZones.find(zone => zone.id === 'dungeon')!
  const dungeon = new Set(world.maps.dungeon.monsterSpawns.map(s => s.kind))
  const foundry = new Set(world.maps.foundry.monsterSpawns.map(s => s.kind))
  const crypt = new Set(world.maps.crypt.monsterSpawns.map(s => s.kind))
  const vault = new Set(world.maps.vault.monsterSpawns.map(s => s.kind))
  for (const kind of dungeonZone.deep) expect(dungeon.has(kind), '1F 不放深層 ' + kind).toBe(false)
  expect(world.maps.dungeon.bossSpawns).toEqual([])
  expect([...dungeon]).toEqual(expect.arrayContaining(['rust-skeleton', 'shield-skeleton', 'bow-skeleton', 'chain-rat', 'tile-slime', 'bellows-tick', 'lock-jaw', 'grate-lurker']))
  expect([...foundry].sort()).toEqual(['brown-mane-brute', 'kiln-wasp', 'magma-imp', 'slag-bat'])
  for (const weak of ['chain-rat', 'tile-slime', 'bellows-tick', 'grate-lurker', 'magma-imp', 'slag-bat', 'slag-golem']) expect(crypt.has(weak), '3F 不混弱怪或石像 ' + weak).toBe(false)
  expect([...crypt]).toEqual(expect.arrayContaining(['salt-mummy', 'tallow-shade', 'kiln-ogre', 'anvil-back', 'riveter', 'chain-warden']))
  for (const kind of dungeonZone.shallow) expect(vault.has(kind), '4F 不放淺層 ' + kind).toBe(false)
  expect([...vault]).toEqual(expect.arrayContaining(['slag-golem', 'hellhound', 'slag-seer', 'chain-warden']))
  expect(world.maps.vault.bossSpawns.map(s => s.kind)).toEqual(['forge-colossus'])
})

it('熄火礦坑三層生態分層：1F 表層礦道、2F 深井礦軌、3F 純深層精銳與首領', () => {
  const mineZone = trainingZones.find(zone => zone.id === 'dead-mine')!
  const f1 = new Set(world.maps.mine.monsterSpawns.map(s => s.kind))
  const f2 = new Set(world.maps.shaft.monsterSpawns.map(s => s.kind))
  const f3 = new Set(world.maps.core.monsterSpawns.map(s => s.kind))
  expect([...f1].sort()).toEqual(['brine-newt', 'canary-ghost', 'glare-bat', 'mine-worm', 'pit-weaver', 'quartz-mole'])
  expect(world.maps.mine.bossSpawns).toEqual([])
  expect([...f2].sort()).toEqual(['blind-driller', 'coal-centipede', 'ore-bloom', 'pyrite-knight', 'rail-haunt', 'shaft-mourner'])
  expect(world.maps.shaft.bossSpawns).toEqual([])
  for (const kind of mineZone.shallow) expect(f3.has(kind), '3F 不放淺層 ' + kind).toBe(false)
  expect([...f3].sort()).toEqual(['ember-miner', 'lodestone-maw', 'rock-centipede', 'vein-colossus'])
  expect(world.maps.core.bossSpawns.map(s => s.kind)).toEqual(['snuffed-overseer'])
})

it('熄燈聖殿三層生態分層：1F 外殿、2F 暗燭迴廊、3F 純深層精銳與首領', () => {
  const templeZone = trainingZones.find(zone => zone.id === 'dim-temple')!
  const f1 = new Set(world.maps.temple.monsterSpawns.map(s => s.kind))
  const f2 = new Set(world.maps.sanctum.monsterSpawns.map(s => s.kind))
  const f3 = new Set(world.maps.altar.monsterSpawns.map(s => s.kind))
  expect([...f1].sort()).toEqual(['ash-priest', 'lamp-golem', 'mirror-wisp', 'pearl-serpent', 'psalm-moth', 'wax-acolyte'])
  expect(world.maps.temple.bossSpawns).toEqual([])
  expect([...f2].sort()).toEqual(['bell-titan', 'choir-skull', 'eclipse-scribe', 'marble-hound', 'relic-thief', 'shroud-dancer'])
  expect(world.maps.sanctum.bossSpawns).toEqual([])
  for (const kind of templeZone.shallow) expect(f3.has(kind), '3F 不放淺層 ' + kind).toBe(false)
  expect([...f3].sort()).toEqual(['altar-griffin', 'cinder-giant', 'dimlight-knight', 'fallen-gargoyle'])
  expect(world.maps.altar.bossSpawns.map(s => s.kind)).toEqual(['dimlight-highpriest'])
})

it('逆潮水道兩層生態分層：1F 淺處水閘、2F 深閘閥室純深處與首領', () => {
  const f1 = new Set(world.maps.sluice.monsterSpawns.map(s => s.kind))
  const f2 = new Set(world.maps.cistern.monsterSpawns.map(s => s.kind))
  expect([...f1].sort()).toEqual(['moss-lizard', 'whistle-conch'])
  expect(world.maps.sluice.bossSpawns).toEqual([])
  expect([...f2].sort()).toEqual(['gear-guard', 'tide-caller'])
  expect(world.maps.cistern.bossSpawns.map(s => s.kind)).toEqual(['valve-colossus'])
})

it('回燈塔七層生態分層：1F–3F 淺處、4F 淺深過渡、5F–6F 純深處、7F 純首領頂台', () => {
  const towerZone = trainingZones.find(zone => zone.id === 'tower')!
  for (const id of ['tower', 'tower-2f', 'tower-3f'] as const) {
    const kinds = new Set(world.maps[id].monsterSpawns.map(s => s.kind))
    for (const kind of towerZone.deep) expect(kinds.has(kind), id + ' 不放深處 ' + kind).toBe(false)
    expect(world.maps[id].bossSpawns).toEqual([])
  }
  const f4 = new Set(world.maps['tower-4f'].monsterSpawns.map(s => s.kind))
  expect([...f4].sort()).toEqual(['backlit-guard', 'beacon-hound', 'mirror-moth'])
  expect(world.maps['tower-4f'].bossSpawns).toEqual([])
  for (const id of ['tower-5f', 'tower-6f'] as const) {
    const kinds = new Set(world.maps[id].monsterSpawns.map(s => s.kind))
    for (const kind of towerZone.shallow) expect(kinds.has(kind), id + ' 不放淺處 ' + kind).toBe(false)
    expect(world.maps[id].bossSpawns).toEqual([])
  }
  expect(world.maps['tower-top'].monsterSpawns).toEqual([])
  expect(world.maps['tower-top'].bossSpawns.map(s => s.kind)).toEqual(['last-watchman'])
})
