import { describe, expect, it } from 'vitest'
import { classes } from '../data/classes'
import { enhancementData } from '../data/enhancement'
import { equipmentSlots } from '../data/equipment'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import { crowdSkeletons } from '../data/monsters-wildlife'
import { skills } from '../data/skills'
import { weaponTypes } from '../data/weapons'
import { world } from '../data/world'
import { trainingZones } from '../data/zones'
import { createGame, type Game } from './game'
import { inSafeZone, isWalkable, type GameMap, type Tile } from './map'
import { mulberry32 } from './random'
import { lineOfSight } from './sight'
import { collectUntil } from './test-support'

const points = { str: 6, dex: 2, con: 4, int: 0, spi: 0 }
const newGame = () => createGame({ world, random: mulberry32(1), monsterKinds, items, skills, classes, weaponTypes, equipmentSlots, enhancement: enhancementData })

/** 地形上走得到：從 from 以四向相鄰一格格擴張，看能不能到 to（不依賴尋路內部）。 */
function reachable(map: GameMap, from: Tile, to: Tile): boolean {
  const seen = new Set([`${from.x},${from.y}`])
  const queue = [from]
  for (const tile of queue) {
    if (tile.x === to.x && tile.y === to.y) return true
    for (const next of [{ x: tile.x + 1, y: tile.y }, { x: tile.x - 1, y: tile.y }, { x: tile.x, y: tile.y + 1 }, { x: tile.x, y: tile.y - 1 }]) {
      const key = `${next.x},${next.y}`
      if (seen.has(key) || !isWalkable(map, next)) continue
      seen.add(key)
      queue.push(next)
    }
  }
  return false
}

/** 建好角色（倍率調成 1：這裡驗證的是資料本身的基礎數值），從城鎮出生點走到南邊城門，進入野外（落在 (11, 1)）。 */
function enterField(game: Game) {
  game.dispatch({ type: 'create-character', classId: 'warden', name: '艾倫', points })
  game.dispatch({ type: 'set-rates', exp: 1, gold: 1, drop: 1 })
  game.dispatch({ type: 'move', to: { x: 11, y: 19 } })
  collectUntil(game, events => events.some(event => event.type === 'map-changed'))
}

describe('世界資料', () => {
  it('只有地城、廢爐鍛坊、熄火礦坑、深井礦軌、熄燈聖殿、逆潮水道、沉鐘墓廊與回燈塔的樓口標成探索樓口', () => {
    const marked = Object.entries(world.maps).flatMap(([id, map]) => map.portals.filter(portal => portal.stairsDown).map(portal => [id, portal.to]))

    // 前四座地下城下樓口各佔 2×3 共六個切換點；回燈塔 1F–6F 上樓口各佔 2×1 共兩個切換點。
    expect(marked).toEqual([
      ...[['dungeon', 'foundry'], ['foundry', 'crypt'], ['mine', 'shaft'], ['shaft', 'core'], ['temple', 'sanctum'], ['sanctum', 'altar'], ['sluice', 'cistern']].flatMap(pair => Array(6).fill(pair)),
      ...[['tower', 'tower-2f'], ['tower-2f', 'tower-3f'], ['tower-3f', 'tower-4f'], ['tower-4f', 'tower-5f'], ['tower-5f', 'tower-6f'], ['tower-6f', 'tower-top']].flatMap(pair => Array(2).fill(pair)),
      ...Array(6).fill(['crypt', 'vault']),
    ])
  })

  it('三十一張地圖含高地、地下支線與引燈海岸；每個場景切換點的目標地圖都存在、落腳點走得到，每個切換點從所在地圖的出生點走得到', () => {
    expect(() => newGame()).not.toThrow()

    expect(Object.entries(world.maps).map(([id, map]) => [id, map.name, map.portals.length])).toEqual([
      ['town', '城鎮', 4],
      ['field', '野外', 11],
      ['dungeon', '地城', 10],
      ['foundry', '廢爐鍛坊', 8],
      ['ferry', '餘燼渡', 6],
      ['wastes', '鏽蝕荒原', 13],
      ['wastes-west', '鏽蝕荒原西岸', 5],
      ['mine', '熄火礦坑', 10],
      ['shaft', '深井礦軌', 8],
      ['core', '熔核監工層', 2],
      ['keep', '灰冠堡', 6],
      ['marsh', '灰沼', 4],
      ['canyon', '焦風峽谷', 5],
      ['temple', '熄燈聖殿', 8],
      ['sanctum', '暗燭迴廊', 8],
      ['altar', '殘燼聖壇', 2],
      ['port', '引燈港', 4],
      ['shoal', '鹽風灘', 4],
      ['dock', '折桅船塢', 5],
      ['sluice', '逆潮水道', 10],
      ['cistern', '深閘閥室', 2],
      ['tower', '回燈塔', 5],
      ['tower-2f', '折射鏡廊', 8],
      ['tower-3f', '雙環風廊', 8],
      ['tower-4f', '逆光石階', 8],
      ['tower-5f', '侍衛窄橋', 8],
      ['tower-6f', '無焰鏡廳', 8],
      ['tower-top', '回燈頂台', 6],
      ['highlands', '風鳴高地', 4],
      ['crypt', '沉鐘墓廊', 8],
      ['vault', '封印地庫', 2],
    ])
    for (const map of Object.values(world.maps)) {
      for (const portal of map.portals) {
        expect(world.maps[portal.to], `通往 ${portal.to}`).toBeDefined()
        expect(reachable(map, map.spawn, portal.at), `(${portal.at.x}, ${portal.at.y}) 走不到`).toBe(true)
      }
    }
  })

  it('建築擋視線、水面不擋：隔著一格建築看不到對面，隔著一格水面看得到', () => {
    /** 每一段橫向連續的該地形，兩端都是可走的格子時，從左端到右端看不看得到。 */
    const across = (map: GameMap, terrain: 'building' | 'water') => {
      const seen: boolean[] = []
      map.terrain.forEach((row, y) =>
        row.forEach((kind, x) => {
          if (kind === terrain || row[x + 1] !== terrain) return
          let end = x + 1
          while (row[end] === terrain) end += 1
          if (isWalkable(map, { x, y }) && isWalkable(map, { x: end, y })) seen.push(lineOfSight(map, { x, y }, { x: end, y }))
        }),
      )
      return seen
    }
    const buildings = Object.values(world.maps).flatMap(map => across(map, 'building'))
    const waters = Object.values(world.maps).flatMap(map => across(map, 'water'))

    expect(buildings.length).toBeGreaterThan(0)
    expect(buildings.every(seen => !seen)).toBe(true)
    expect(waters.length).toBeGreaterThan(0)
    expect(waters.every(seen => seen)).toBe(true)
  })

  it('城鎮整張都是安全區、沒有怪物；八位 NPC 各司其職，商人賣藥水、回城卷軸、屬性重置道具（1 級價 3,400）與入門裝備', () => {
    const game = newGame()
    const town = world.maps.town

    expect(game.snapshot().mapId).toBe('town')
    expect(game.snapshot().monsters).toEqual([])
    expect(inSafeZone(town, { x: 0, y: 0 })).toBe(true)
    expect(inSafeZone(town, { x: 41, y: 19 })).toBe(true)
    expect((world.maps.field).safeZone).toEqual([])
    expect((world.maps.dungeon).safeZone).toEqual([])
    expect(game.snapshot().npcs.map(({ id, role, name }) => ({ id, role, name }))).toEqual([
      { id: 'merchant', role: 'merchant', name: '商人' },
      { id: 'priest', role: 'priest', name: '祭司' },
      { id: 'teleporter', role: 'teleporter', name: '傳送師' },
      { id: 'storekeeper', role: 'storekeeper', name: '倉庫管理員' },
      { id: 'recruiter', role: 'recruiter', name: '招募官' },
      { id: 'guard', role: 'guard', name: '守衛' },
      { id: 'hearth-smith', role: 'merchant', name: '鍛刃師' },
      { id: 'hearth-baker', role: 'merchant', name: '麵餅師' },
    ])
    expect(game.snapshot().npcs[0]?.stock.map(({ item, price }) => ({ name: item.name, price }))).toEqual([
      { name: 'HP 藥水', price: 30 },
      { name: '強效 HP 藥水', price: 90 },
      { name: 'MP 藥水', price: 30 },
      { name: '強效 MP 藥水', price: 90 },
      { name: '回城卷軸', price: 60 },
      { name: '爐邊麵餅', price: 8 },
      { name: '煙燻肉乾', price: 20 },
      { name: '武器強化卷軸', price: 500 },
      { name: '防具強化卷軸', price: 350 },
      { name: '屬性重置道具', price: 3400 },
      { name: '生鏽短劍', price: 45 },
      { name: '鍛鐵長劍', price: 220 },
      { name: '皮背心', price: 50 },
      { name: '灰燼短弓', price: 150 },
      { name: '餘燼法杖', price: 170 },
      { name: '煙燼雙刃', price: 190 },
      { name: '灰燼迴旋刃', price: 190 },
      { name: '灰燼燈杖', price: 190 },
      { name: '木製圓盾', price: 50 },
      { name: '鐵鑄鳶盾', price: 200 },
      { name: '皮帽', price: 40 },
      { name: '鐵頂盔', price: 140 },
      { name: '布手套', price: 35 },
      { name: '鎖環護手', price: 130 },
      { name: '皮靴', price: 75 },
      { name: '鐵脛甲', price: 170 },
      { name: '灰燼披風', price: 75 },
      { name: '餘燼斗篷', price: 180 },
      { name: '骨雕護符', price: 100 },
      { name: '餘燼墜飾', price: 220 },
      { name: '銅戒指', price: 60 },
      { name: '歸途戒指', price: 120 },
      { name: '灰燼印戒', price: 250 },
      { name: '灰燼箭', price: 2 },
      { name: '技能書：戰意燃燒', price: 150 },
      { name: '技能書：引火', price: 240 },
      { name: '技能書：燼目', price: 150 },
      { name: '技能書：燼步', price: 220 },
      { name: '技能書：火球', price: 200 },
      { name: '技能書：睡眠', price: 230 },
      { name: '技能書：附毒', price: 150 },
      { name: '技能書：迅影', price: 220 },
      { name: '技能書：三連刃', price: 220 },
      { name: '技能書：步影', price: 240 },
      { name: '技能書：燈戰意', price: 150 },
      { name: '技能書：號令', price: 220 },
      { name: '技能書：喚歸', price: 240 },
      { name: '技能書：喚燼焰靈', price: 200 },
      { name: '一階變身卷軸', price: 150 },
      { name: '綠色藥水', price: 60 },
      { name: '強效綠色藥水', price: 160 },
      { name: '勇氣藥水', price: 60 },
      { name: '藍色藥水', price: 60 },
      { name: '智慧藥水', price: 60 },
      { name: '鐵皮藥劑', price: 60 },
      { name: '鷹眼藥劑', price: 60 },
      { name: '巨力藥劑', price: 60 },
      { name: '靈巧藥劑', price: 60 },
      { name: '風葉餅乾', price: 60 },
      { name: '影露', price: 60 },
      { name: '赤焰酒', price: 60 },
      { name: '星露蜜', price: 60 },
      { name: '聖燈香膏', price: 60 },
      { name: '技能書：疾行術', price: 150 },
      { name: '技能書：巨力術', price: 150 },
      { name: '技能書：靈巧術', price: 150 },
      { name: '技能書：岩膚術', price: 150 },
      { name: '技能書：祝刃術', price: 150 },
      { name: '技能書：凝神術', price: 150 },
      { name: '技能書：回春術', price: 150 },
      { name: '技能書：熾魂術', price: 150 },
    ])
    expect(game.snapshot().npcs.find(npc => npc.id === 'guard')?.line).toContain('地城')
  })

  it('新角色從城鎮出生點走得到野外；野外走得到地城', () => {
    const game = newGame()

    enterField(game)

    expect(game.snapshot()).toMatchObject({ mapId: 'field', player: { x: 41, y: 1 } })
    const field = world.maps.field
    const toDungeon = field.portals.find(portal => portal.to === 'dungeon')
    expect(toDungeon && reachable(field, field.spawn, toDungeon.at)).toBe(true)
    const dungeon = world.maps.dungeon
    expect(dungeon.portals.every(portal => reachable(dungeon, dungeon.spawn, portal.at))).toBe(true)
  })

  it('每區有淺處與深處的一般怪：野外入口附近是被動的甲蟲與飛蛾、深一點是焦殼螳，往深處是主動的野狼、餘燼鴉、遠程的灼喉蜥與野豬，地城是更強的主動蝙蝠、小鬼與石像，一路掉寶更好；每區另有一隻被動的首領（溫馴生物不計）', () => {
    const bosses = trainingZones.map(zone => zone.boss)
    const kindsOf = (map: GameMap) => [...new Set(map.monsterSpawns.map(spawn => spawn.kind))].filter(kind => !bosses.includes(kind) && !monsterKinds[kind]?.tame)
    const field = world.maps.field
    const dungeon = world.maps.dungeon
    const behaviours = (kinds: readonly string[]) => kinds.map(kind => monsterKinds[kind]?.behaviour)

    const fieldOriginals = ['ash-beetle', 'ember-moth', 'scorch-mantis', 'ash-wolf', 'ember-crow', 'cinder-spitter', 'cinder-boar']
    const dungeonOriginals = ['slag-bat', 'magma-imp', 'slag-golem']
    const dungeonKinds = [...new Set(['dungeon', 'foundry', 'crypt', 'vault'].flatMap(id => kindsOf(world.maps[id])))]
    expect(kindsOf(field)).toHaveLength(28)
    expect(kindsOf(field)).toEqual(expect.arrayContaining(fieldOriginals))
    expect(behaviours(fieldOriginals)).toEqual(['passive', 'passive', 'passive', 'aggressive', 'aggressive', 'aggressive', 'aggressive'])
    expect(dungeonKinds).toHaveLength(21)
    expect(dungeonKinds).toEqual(expect.arrayContaining(dungeonOriginals))
    expect(behaviours(dungeonOriginals)).toEqual(['aggressive', 'aggressive', 'aggressive'])
    expect(bosses.map(boss => monsterKinds[boss]?.behaviour)).toEqual(bosses.map(() => 'passive'))
    expect(field.bossSpawns.map(spawn => spawn.kind)).toEqual(['ash-broodmother', 'ash-packlord'])
    expect(dungeon.bossSpawns).toEqual([])
    expect(world.maps.vault.bossSpawns.map(spawn => spawn.kind)).toEqual(['forge-colossus'])
    const strongestInField = Math.max(...kindsOf(field).map(kind => monsterKinds[kind]?.maxHp ?? 0))
    // 地城 1F 的骷髏是刻意做脆的成群怪（打怪體感規格「骷髏強度」），不比血量。
    expect(Math.min(...dungeonKinds.filter(kind => !crowdSkeletons.includes(kind)).map(kind => monsterKinds[kind]?.maxHp ?? 0))).toBeGreaterThan(strongestInField)
    // 入口附近（離城門落腳點 10 格內）沒有主動怪，主動怪的視野也碰不到落腳點。
    for (const spawn of field.monsterSpawns) {
      const kind = monsterKinds[spawn.kind]
      if (kind?.behaviour !== 'aggressive') continue
      expect(Math.hypot(spawn.at.x - field.spawn.x, spawn.at.y - field.spawn.y)).toBeGreaterThan(20)
    }
  })

  it('甲蟲必掉灰燼甲殼與 2 到 6 枚金幣，掉寶表引用的道具都存在', () => {
    const game = newGame()
    enterField(game)
    game.dispatch({ type: 'attack', monsterId: 1 })

    const dropped = collectUntil(game, events => events.some(event => event.type === 'killed'), 60_000).flatMap(event => (event.type === 'loot-dropped' ? [event.loot] : []))

    expect(dropped).toContainEqual({ kind: 'item', itemId: 'ash-shell', name: '灰燼甲殼', rarity: 'common', enhancement: 0, quantity: 1 })
    const gold = dropped.find(loot => loot.kind === 'gold')
    expect(gold?.kind === 'gold' && gold.amount).toBeGreaterThanOrEqual(2)
    expect(gold?.kind === 'gold' && gold.amount).toBeLessThanOrEqual(6)
  })

  it('剛建角的守爐衛在 1 倍下打倒一隻甲蟲得 1 點經驗（0.5 四捨五入）；經驗倍率調到預設的 10 後每隻甲蟲得 5 點，升 2 級要 1,500 點所以還在 1 級', () => {
    const game = newGame()
    enterField(game)
    expect(game.snapshot().monsters.slice(0, 2).map(({ kind, hp, mode }) => ({ kind, hp, mode }))).toEqual([
      { kind: 'ash-beetle', hp: 30, mode: 'idle' },
      { kind: 'ash-beetle', hp: 30, mode: 'idle' },
    ])
    game.dispatch({ type: 'attack', monsterId: 1 })
    collectUntil(game, events => events.some(event => event.type === 'killed'), 60_000)
    expect(game.snapshot().character).toMatchObject({ level: 1, exp: 1, unspentPoints: 0 })

    game.dispatch({ type: 'set-rates', exp: 10 })
    for (const monsterId of [2, 3]) {
      game.dispatch({ type: 'attack', monsterId })
      collectUntil(game, events => events.some(event => event.type === 'killed'), 60_000)
    }

    expect(game.snapshot().character).toMatchObject({ level: 1, exp: 11, unspentPoints: 0 })
  })

  it('新遊戲的倍率預設是經驗 10、金幣 10、掉寶 3，建角時職業是守爐衛', () => {
    const game = newGame()
    game.dispatch({ type: 'create-character', classId: 'warden', name: '艾倫', points })

    expect(game.snapshot().rates).toEqual({ exp: 10, gold: 10, drop: 3 })
    expect(game.snapshot().character).toMatchObject({ classId: 'warden', className: '守爐衛' })
  })

  it('起始配備與技能資料有效：新角色帶 HP 藥水 2、MP 藥水 1、回城卷軸 1、限時傳送道具 1，學會烈焰重擊與灰燼護體，快捷欄 1 到 5 格依序是兩個技能與三種消耗品', () => {
    const game = newGame()

    game.dispatch({ type: 'create-character', classId: 'warden', name: '艾倫', points: { str: 6, dex: 2, con: 4, int: 0, spi: 0 } })

    const { inventory, hotbar, skills: learned } = game.snapshot()
    expect(learned.map(skill => skill.id)).toEqual(['flame-strike', 'ash-ward'])
    expect(inventory.pack.map(({ item, quantity }) => [item.id, quantity])).toEqual([['hp-potion', 2], ['hearth-cake', 3], ['mp-potion', 1], ['return-scroll', 1], ['ember-waymark', 1]])
    expect(hotbar.map(slot => (slot?.kind === 'skill' ? slot.skill.id : slot?.kind === 'item' ? slot.item.id : null))).toEqual([
      'flame-strike',
      'ash-ward',
      null,
      'hp-potion',
      'mp-potion',
      'return-scroll',
      ...Array.from({ length: 10 }, () => null),
    ])
  })
})
