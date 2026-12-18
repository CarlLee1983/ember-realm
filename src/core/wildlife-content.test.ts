import { expect, it } from 'vitest'
import { monsterKinds } from '../data/monsters'
import { rateRules } from '../data/rates'
import { scaledExp } from './rates'
import { world } from '../data/world'
import { trainingZones } from '../data/zones'

it('八個練功區各有十六種獨有生物（含首領與溫馴生物）', () => {
  const roster = trainingZones.flatMap(zone => {
    const kinds = [...zone.shallow, ...zone.deep, ...zone.tame, zone.boss]
    expect(kinds, zone.name).toHaveLength(16)
    return kinds
  })
  expect(new Set(roster).size).toBe(128)
  expect(new Set(roster.map(id => monsterKinds[id]!.name)).size).toBe(128)
  expect(new Set(roster)).toEqual(new Set(Object.keys(monsterKinds)))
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

it('地城淺處的新怪也能掉落雙刃與迴旋刃，深處保有較高掉率', () => {
  const dungeon = trainingZones.find(zone => zone.id === 'dungeon')!
  for (const weapon of ['slag-knives', 'slag-whirl']) {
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
