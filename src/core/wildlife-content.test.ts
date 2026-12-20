import { huntingSpecialties } from '../data/hunting-specialties'
import { items } from '../data/items'
import { isWalkable } from './map'
import { entryChance } from './loot'
import { expect, it } from 'vitest'
import { monsterKinds } from '../data/monsters'
import { rateRules } from '../data/rates'
import { scaledExp } from './rates'
import { world } from '../data/world'
import { trainingZones } from '../data/zones'

it('原八區的地城有二十一種、後四區各有十七種獨有生物，其餘各有十六種（含首領與溫馴生物）', () => {
  const roster = trainingZones.slice(0, 8).flatMap(zone => {
    const kinds = [...zone.shallow, ...zone.deep, ...zone.tame, zone.boss]
    const count = zone.id === 'dungeon' ? 21 : ['dead-mine', 'grey-marsh', 'scorch-canyon', 'dim-temple'].includes(zone.id) ? 17 : 16
    expect(kinds, zone.name).toHaveLength(count)
    return kinds
  })
  expect(new Set(roster).size).toBe(137)
  expect(new Set(roster.map(id => monsterKinds[id]!.name)).size).toBe(137)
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
        const distance = Math.max(Math.abs(arrival.x - at.x), Math.abs(arrival.y - at.y))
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

it('地城北廳以近戰骷髏為主，中央留通路，入口兩側可以逐隻打', () => {
  const hall = world.maps.dungeon.monsterSpawns.filter(({ at }) => at.y <= 7)
  expect(hall.map(s => s.kind).sort()).toEqual([
    'bow-skeleton', 'bow-skeleton', 'lock-jaw', 'rust-skeleton', 'rust-skeleton',
    'rust-skeleton', 'rust-skeleton', 'rust-skeleton', 'salt-mummy', 'shield-skeleton',
  ])
  for (const { kind, at } of hall) {
    expect(monsterKinds[kind].behaviour).toBe('passive')
    expect([11, 12]).not.toContain(at.x)
  }
  const near = hall.filter(({ kind, at }) => kind === 'rust-skeleton' && at.y <= 4 && at.x >= 7 && at.x <= 16)
  expect(near.length).toBeGreaterThanOrEqual(2)
})

it('從入口側貼近北廳每一隻骷髏，都在下一廳主動怪的初始警戒距離外', () => {
  const map = world.maps.dungeon
  const skeletons = map.monsterSpawns.filter(s => s.at.y <= 7 && s.kind.endsWith('-skeleton'))
  const threats = map.monsterSpawns.filter(s => monsterKinds[s.kind].behaviour === 'aggressive')
  for (const { at } of skeletons) {
    const front = [-1, 0, 1].map(dx => ({ x: at.x + dx, y: at.y - 1 })).filter(tile => isWalkable(map, tile))
    expect(front.length).toBeGreaterThan(0)
    for (const { x, y } of front) {
      // 主動怪以直線距離索敵，隔牆也會追擊。
      for (const threat of threats) {
        const distance = Math.hypot(threat.at.x - x, threat.at.y - y)
        expect(distance, threat.kind + ' → ' + x + ',' + y).toBeGreaterThan(monsterKinds[threat.kind].sightRange)
      }
    }
  }
})

it('墓廊東翼兩廳各有食人魔，保留鎖獄衛', () => {
  const east = world.maps.crypt.monsterSpawns.filter(({ at }) => at.x >= 28 && at.y <= 21)
  expect(east.filter(s => s.kind === 'chain-warden')).toHaveLength(1)
  const ogres = east.filter(s => s.kind === 'kiln-ogre')
  expect(ogres.filter(s => s.at.y <= 10)).toHaveLength(2)
  expect(ogres.filter(s => s.at.y >= 14)).toHaveLength(3)
  expect(east).toHaveLength(6)
})

it('骷髏與食人魔低閃避、正常重生，有區域掉落但不搶化身獵物的卷軸', () => {
  const sword = monsterKinds['rust-skeleton']
  const shield = monsterKinds['shield-skeleton']
  const bow = monsterKinds['bow-skeleton']
  const ogre = monsterKinds['kiln-ogre']
  for (const monster of [sword, shield, bow, ogre]) {
    expect(monster.behaviour).toBe('passive')
    expect(monster.dodge).toBeLessThanOrEqual(6)
    expect(monster.respawnMs).toBeGreaterThanOrEqual(50_000)
    expect(monster.respawnMs).toBeLessThanOrEqual(65_000)
    const drops = monster.loot!.entries.map(entry => entry.itemId)
    expect(drops).toContain(monster === ogre ? 'golem-core' : 'imp-horn')
    expect(drops).not.toContainEqual(expect.stringMatching(/^transform-scroll-/))
  }
  expect([sword.range, shield.range, bow.range, ogre.range]).toEqual([1, 1, 3, 1])
  expect(shield.defense).toBeGreaterThan(sword.defense)
  expect(shield.moveSpeed).toBeLessThan(sword.moveSpeed)
  expect(bow.attackIntervalMs).toBeGreaterThan(sword.attackIntervalMs)
  expect(ogre.maxHp).toBeGreaterThan(2 * shield.maxHp)
  expect(ogre.defense).toBeLessThan(sword.defense)
  expect(ogre.attack).toBeGreaterThan(monsterKinds['slag-golem'].attack)
  expect(ogre.attackIntervalMs).toBeGreaterThan(monsterKinds['slag-golem'].attackIntervalMs)
})

it('北廳換群落後，墓廊仍有鏈尾鼠、釉磚泥怪與窯蜂，地城仍有渣晶先知與砧背獸', () => {
  expect(world.maps.crypt.monsterSpawns.map(s => s.kind)).toEqual(expect.arrayContaining(['chain-rat', 'tile-slime', 'kiln-wasp']))
  expect(world.maps.dungeon.monsterSpawns.map(s => s.kind)).toEqual(expect.arrayContaining(['slag-seer', 'anvil-back']))
})
