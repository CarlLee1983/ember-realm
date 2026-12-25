import { describe, expect, it } from 'vitest'
import { parseMap, type Tile } from './map'
import { createTestGame, monsterKind, bossKind } from './test-support'
import { completeZones, testZone, twoTownWorld } from './test-worlds'
import type { World } from './world'

const kinds = { dummy: monsterKind(), boss: bossKind() }
const build = (world: World) => () => createTestGame(world, { monsterKinds: kinds })

/** 兩個據點的小型世界，只換掉區表。 */
const withZones = (zones: World['zones']): World => ({ ...twoTownWorld(), zones })
const zoneA = testZone('fieldA', 'alpha', { id: 'zone-a', levels: { from: 1, to: 5 } })
const zoneB = testZone('fieldB', 'beta', { id: 'zone-b', levels: { from: 5, to: 10 } })

describe('世界資料檢查：航線', () => {
  const ferrymanOf = (to: string, arrival: Tile) => ({ id: `boat-to-${to}`, role: 'ferryman', name: '船夫', at: { x: 3, y: 0 }, to, arrival }) as const
  /** 甲鎮與乙鎮各一位船夫互相載客；back 換掉乙鎮那位。 */
  function ferryWorld(outbound = ferrymanOf('beta', { x: 4, y: 0 }), back = ferrymanOf('alpha', { x: 4, y: 0 })): World {
    const world = twoTownWorld()
    const { alpha, beta } = world.maps
    return { ...world, maps: { ...world.maps, alpha: { ...alpha!, npcs: [...alpha!.npcs, outbound] }, beta: { ...beta!, npcs: [...beta!.npcs, back] } } }
  }

  it('兩端成對的航線建得起來', () => {
    expect(build(ferryWorld())).not.toThrow()
  })

  it('對岸地圖不存在、落腳點走不到或在切換點上，建立失敗', () => {
    expect(build(ferryWorld(ferrymanOf('nowhere', { x: 4, y: 0 })))).toThrow('船夫 boat-to-nowhere 的對岸地圖不存在：nowhere')
    expect(build(ferryWorld(ferrymanOf('beta', { x: 4, y: 9 })))).toThrow('船夫 boat-to-beta 的落腳點走不到：(4, 9)')
    expect(build(ferryWorld(ferrymanOf('beta', { x: 9, y: 0 })))).toThrow('船夫 boat-to-beta 的落腳點本身是場景切換點：(9, 0)')
  })

  it('落腳點上站著 NPC，建立失敗', () => {
    expect(build(ferryWorld(ferrymanOf('beta', { x: 5, y: 0 })))).toThrow('船夫 boat-to-beta 的落腳點站著 NPC：(5, 0)')
  })

  it('對岸沒有載回來的船夫，建立失敗', () => {
    expect(build(ferryWorld(ferrymanOf('beta', { x: 4, y: 0 }), ferrymanOf('fieldB', { x: 4, y: 0 })))).toThrow('船夫 boat-to-beta 的對岸沒有回程船夫：beta')
    const world = ferryWorld()
    const beta = world.maps.beta!
    expect(build({ ...world, maps: { ...world.maps, beta: { ...beta, npcs: beta.npcs.filter(npc => npc.role !== 'ferryman') } } })).toThrow('船夫 boat-to-beta 的對岸沒有回程船夫：beta')
  })
})

describe('世界資料檢查：據點', () => {
  it('合法的兩個據點世界建得起來', () => {
    expect(build(twoTownWorld())).not.toThrow()
  })

  it('世界沒有據點、據點 id 重複、據點從起點走不到，都建立失敗', () => {
    const { maps } = twoTownWorld()
    const noSettlement = Object.fromEntries(Object.entries(maps).map(([id, map]) => [id, { ...map, settlement: undefined }]))
    expect(build({ maps: noSettlement, start: 'alpha', zones: [] })).toThrow('世界沒有據點')
    expect(build({ ...twoTownWorld(), maps: { ...maps, beta: { ...maps.beta!, settlement: { id: 'alpha', name: '重複', teleportFee: 150 } } } })).toThrow('據點 id 重複：alpha')
    const island = parseMap(['..'], { x: 0, y: 0 }, [], { settlement: { id: 'island', name: '孤島', teleportFee: 150 }, safeZone: [{ x: 0, y: 0, width: 2, height: 1 }] })
    expect(build({ ...twoTownWorld(), maps: { ...maps, island } })).toThrow('據點 island 從起點走不到')
  })

  it('據點的傳送費不是非負整數，建立失敗（0 是合法的免費）', () => {
    const { maps } = twoTownWorld()
    const withFee = (teleportFee: number) => build({ ...twoTownWorld(), maps: { ...maps, beta: { ...maps.beta!, settlement: { id: 'beta', name: '乙鎮', teleportFee } } } })

    expect(withFee(-1)).toThrow('據點 beta 的傳送費要是非負整數：-1')
    expect(withFee(1.5)).toThrow('據點 beta 的傳送費要是非負整數：1.5')
    expect(withFee(0)).not.toThrow()
  })

  it('據點缺少必備的 NPC 角色（傳入的角色清單是資料），建立失敗；角色補齊就建得起來', () => {
    const roles = ['merchant', 'storekeeper'] as const
    const buildWith = (world: World) => () => createTestGame(world, { monsterKinds: kinds, settlementRoles: roles })
    expect(buildWith(twoTownWorld())).toThrow('缺少必備的 NPC 角色：merchant')
    const { maps } = twoTownWorld()
    const crew = [
      { id: 'shop', role: 'merchant', name: '商人', at: { x: 1, y: 0 }, stock: [] },
      { id: 'keeper', role: 'storekeeper', name: '管理員', at: { x: 2, y: 0 } },
    ] as const
    const full = { ...maps, alpha: { ...maps.alpha!, npcs: crew }, beta: { ...maps.beta!, npcs: crew } }
    expect(buildWith({ ...twoTownWorld(), maps: full })).not.toThrow()
    expect(buildWith({ ...twoTownWorld(), maps: { ...full, beta: { ...full.beta!, npcs: full.beta!.npcs.slice(1) } } })).toThrow('據點 beta 缺少必備的 NPC 角色：merchant')
  })

  it('據點地圖要整張是安全區，所以也不能放怪物（組地圖時就擋）', () => {
    expect(() => parseMap(['...'], { x: 0, y: 0 }, [], { settlement: { id: 's', name: '鎮', teleportFee: 150 }, safeZone: [{ x: 0, y: 0, width: 2, height: 1 }] })).toThrow('必須整張都是安全區')
    expect(() => parseMap(['...'], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 2, y: 0 } }], { settlement: { id: 's', name: '鎮', teleportFee: 150 }, safeZone: [{ x: 0, y: 0, width: 3, height: 1 }] })).toThrow('生成在安全區內')
  })

  it('據點的出生點被建築圍住、走不到場景切換點或 NPC 旁邊，建立失敗', () => {
    const { maps } = twoTownWorld()
    const walled = parseMap(['.#........'], { x: 0, y: 0 }, [], { settlement: { id: 'alpha', name: '甲鎮', teleportFee: 150 }, safeZone: [{ x: 0, y: 0, width: 10, height: 1 }], portals: [{ at: { x: 9, y: 0 }, to: 'fieldA', arrival: { x: 1, y: 0 } }] })
    expect(build({ ...twoTownWorld(), maps: { ...maps, alpha: walled } })).toThrow('據點 alpha 的出生點走不到場景切換點')
    const sealedKeeper = parseMap(['..#.......'], { x: 0, y: 0 }, [], { settlement: { id: 'alpha', name: '甲鎮', teleportFee: 150 }, safeZone: [{ x: 0, y: 0, width: 10, height: 1 }], npcs: [{ id: 'keeper', role: 'storekeeper', name: '管理員', at: { x: 4, y: 0 } }] })
    expect(build({ ...twoTownWorld(), maps: { ...maps, alpha: sealedKeeper } })).toThrow('據點 alpha 的出生點走不到 NPC keeper 的旁邊')
  })
})

describe('世界資料檢查：練功地圖的入口', () => {
  /** 換掉甲野的地形（第 0 列，第 1 列不動）與入口。 */
  const withField = (entrance: Tile | undefined, row = '............') => {
    const world = twoTownWorld()
    const { entrance: _, ...fieldA } = world.maps.fieldA!
    const terrain = parseMap([row, row], { x: 1, y: 0 }).terrain
    return build({ ...world, maps: { ...world.maps, fieldA: { ...fieldA, terrain, ...(entrance ? { entrance } : {}) } } })
  }

  it('沒指定入口就建立失敗（組地圖時不補預設值），據點不需要', () => {
    expect(parseMap(['..'], { x: 0, y: 0 }).entrance).toBeUndefined()
    expect(withField(undefined)).toThrow('地圖 fieldA 沒有指定入口')
    expect(withField({ x: 1, y: 0 })).not.toThrow()
  })

  it('入口在不可通行的格子或地圖外，建立失敗', () => {
    expect(withField({ x: 3, y: 0 }, '...#........')).toThrow('地圖 fieldA 的入口不可通行：(3, 0)')
    expect(withField({ x: 12, y: 0 })).toThrow('地圖 fieldA 的入口不可通行：(12, 0)')
  })

  it('入口本身是場景切換點，建立失敗', () => {
    expect(withField({ x: 0, y: 0 })).toThrow('地圖 fieldA 的入口本身是場景切換點：(0, 0)')
  })

  it('從這張圖的出入落腳點走不到入口，建立失敗', () => {
    // 甲野的落腳點是 (1, 0) 與 (10, 0)；(5, 0) 被兩道牆關在中間。
    expect(withField({ x: 5, y: 0 }, '....#.#.....')).toThrow('地圖 fieldA 從出入落腳點走不到入口：(5, 0)')
  })
})

describe('世界資料檢查：練功區表', () => {
  it('每張非據點地圖至少屬於一個區', () => {
    expect(build(withZones([zoneA]))).toThrow('地圖 fieldB 不屬於任何練功區')
  })

  it('區的據點、地圖、怪物與首領種類不存在，或地圖是據點，建立失敗', () => {
    expect(build(withZones([zoneA, { ...zoneB, settlement: 'gone' }]))).toThrow('據點不存在：gone')
    expect(build(withZones([zoneA, { ...zoneB, maps: [{ mapId: 'nowhere' }] }]))).toThrow('世界沒有這張地圖：nowhere')
    expect(build(withZones([zoneA, { ...zoneB, shallow: ['ghost'] }]))).toThrow('怪物種類不存在：ghost')
    expect(build(withZones([zoneA, { ...zoneB, boss: 'ghost' }]))).toThrow('怪物種類不存在：ghost')
    expect(build(withZones([zoneA, { ...zoneB, tame: ['ghost'] }]))).toThrow('怪物種類不存在：ghost')
    expect(build(withZones([zoneA, { ...zoneB, maps: [{ mapId: 'beta' }] }]))).toThrow('的地圖是據點：beta')
  })

  it('等級段要從 1 級起、首尾相接（下緣不得高於前一區上緣）、上緣大於下緣；id 不得重複；死亡分級要在規則表裡', () => {
    expect(build(withZones([{ ...zoneA, levels: { from: 2, to: 5 } }, zoneB]))).toThrow('練功區 zone-a 的等級段沒有接上前一區')
    expect(build(withZones([zoneA, { ...zoneB, levels: { from: 6, to: 10 } }]))).toThrow('練功區 zone-b 的等級段沒有接上前一區')
    expect(build(withZones([zoneA, { ...zoneB, levels: { from: 5, to: 5 } }]))).toThrow('等級段上緣要大於下緣')
    expect(build(withZones([zoneA, { ...zoneB, id: 'zone-a' }]))).toThrow('練功區 zone-a 的 id 重複')
    expect(build(withZones([zoneA, { ...zoneB, deathGrade: 'doomed' as never }]))).toThrow('死亡分級不合法：doomed')
  })

  it('高等區離起點比低等區近也可以：區的順序只看等級段，不看地圖隔幾張', () => {
    const low = { ...zoneB, levels: { from: 1, to: 5 }, shallow: ['dummy'] }
    const high = { ...zoneA, levels: { from: 5, to: 10 }, shallow: ['dummy'] }
    expect(build(withZones([low, high]))).not.toThrow()
  })

  it('共用一張地圖的區要各自宣告矩形，矩形不能重疊、不能超出地圖', () => {
    const half = (x: number) => ({ x, y: 0, width: 6, height: 2 })
    const shared = (rects: readonly [Partial<{ x: number; y: number; width: number; height: number }> | undefined, Partial<{ x: number; y: number; width: number; height: number }> | undefined]) =>
      completeZones(
        withZones([
          testZone('fieldA', 'alpha', { id: 'zone-a', levels: { from: 1, to: 5 }, maps: [{ mapId: 'fieldA', ...(rects[0] ? { rect: { ...half(0), ...rects[0] } } : {}) }] }),
          testZone('fieldA', 'alpha', { id: 'zone-c', levels: { from: 5, to: 10 }, maps: [{ mapId: 'fieldA', ...(rects[1] ? { rect: { ...half(6), ...rects[1] } } : {}) }] }),
          testZone('fieldB', 'beta', { id: 'zone-b', levels: { from: 10, to: 15 } }),
        ]),
      )

    expect(build(shared([{}, {}]))).not.toThrow()
    expect(build(shared([undefined, {}]))).toThrow('練功區 zone-a 與其他區共用地圖 fieldA，要宣告區域矩形')
    expect(build(shared([{ width: 7 }, {}]))).toThrow('區域矩形重疊')
    expect(build(shared([{}, { x: 8 }]))).toThrow('練功區 zone-c 在 fieldA 的區域矩形超出地圖')
  })
})

/** 戶外的 3×3 據點，成對切換點由相鄰關係生成（相鄰兩圖左上角差 3 格）。 */
function continentOf(places: Readonly<Record<string, Tile>>, borders: readonly (readonly [string, string])[]): World {
  const maps = Object.fromEntries(Object.entries(places).map(([id, place]) => {
    const portals = borders.flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : [])).map(to => {
      const dx = Math.sign(places[to]!.x - place.x), dy = Math.sign(places[to]!.y - place.y)
      // 對面的回程切換點再往內一格就是落腳點：3×3 圖的中心。
      return { at: { x: 1 + dx, y: 1 + dy }, to, arrival: { x: 1, y: 1 } }
    })
    return [id, parseMap(['...', '...', '...'], { x: 1, y: 1 }, [], {
      settlement: { id, name: id, teleportFee: 150 }, safeZone: [{ x: 0, y: 0, width: 3, height: 3 }], portals,
    })]
  }))
  return { maps, start: Object.keys(places)[0]!, zones: [], outdoors: places }
}

describe('世界資料檢查：大陸的樞紐', () => {
  const places = { hub: { x: 3, y: 3 }, north: { x: 3, y: 0 }, east: { x: 6, y: 3 }, south: { x: 3, y: 6 } }

  it('一座據點直接連到三座就建得起來', () => {
    // 東北與東南兩座把外圈接起來，拿掉樞紐也走得通。
    const ringed = { ...places, corner: { x: 6, y: 0 }, cape: { x: 6, y: 6 } }
    const rim = [['north', 'corner'], ['corner', 'east'], ['east', 'cape'], ['cape', 'south']] as const
    expect(build(continentOf(ringed, [['hub', 'north'], ['hub', 'east'], ['hub', 'south'], ...rim]))).not.toThrow()
  })

  it('四座據點只串成一條線，建立失敗', () => {
    const line = { a: { x: 0, y: 0 }, b: { x: 3, y: 0 }, c: { x: 6, y: 0 }, d: { x: 9, y: 0 } }
    expect(build(continentOf(line, [['a', 'b'], ['b', 'c'], ['c', 'd']]))).toThrow('大陸沒有樞紐')
  })

  it('只能穿過獨立場景到的據點不算直接連到', () => {
    const base = continentOf(places, [['hub', 'north'], ['hub', 'east']])
    const door = (x: number, to: string, arrival: Tile) => ({ at: { x, y: 2 }, to, arrival })
    const withDoor = (id: string, x: number) => ({ ...base.maps[id]!, portals: [...base.maps[id]!.portals, door(x, 'cave', { x, y: 1 })] })
    const cave = parseMap(['..........', '..........', '..........'], { x: 0, y: 0 }, [], {
      entrance: { x: 0, y: 1 }, portals: [door(0, 'hub', { x: 0, y: 1 }), door(2, 'south', { x: 2, y: 1 })],
    })
    const world = completeZones({ ...base, maps: { ...base.maps, hub: withDoor('hub', 0), south: withDoor('south', 2), cave }, zones: [testZone('cave', 'hub')] })
    expect(build(world)).toThrow('大陸沒有樞紐')
  })

  it('沒有戶外的世界不查', () => {
    const line = { a: { x: 0, y: 0 }, b: { x: 3, y: 0 }, c: { x: 6, y: 0 }, d: { x: 9, y: 0 } }
    const { outdoors: _, ...indoor } = continentOf(line, [['a', 'b'], ['b', 'c'], ['c', 'd']])
    expect(build(indoor)).not.toThrow()
  })
})

describe('世界資料檢查：獨立場景不是唯一通道', () => {
  const places = { left: { x: 0, y: 0 }, right: { x: 3, y: 0 } }

  /** 兩座據點各開一道門到地洞；outdoorLink 決定它們之間有沒有戶外路。 */
  const throughCave = (outdoorLink: boolean): World => {
    const base = continentOf(places, outdoorLink ? [['left', 'right']] : [])
    const door = (x: number, to: string, arrival: Tile) => ({ at: { x, y: 2 }, to, arrival })
    const withDoor = (id: string, x: number) => ({ ...base.maps[id]!, portals: [...base.maps[id]!.portals, door(x, 'cave', { x, y: 1 })] })
    const cave = parseMap(['..........', '..........', '..........'], { x: 0, y: 0 }, [], {
      entrance: { x: 0, y: 1 }, portals: [door(0, 'left', { x: 0, y: 1 }), door(2, 'right', { x: 2, y: 1 })],
    })
    return completeZones({ ...base, maps: { left: withDoor('left', 0), right: withDoor('right', 2), cave }, zones: [testZone('cave', 'left')] })
  }

  it('戶外的野地是唯一通道不算獨立場景', () => {
    const line = { a: { x: 0, y: 0 }, meadow: { x: 3, y: 0 }, b: { x: 6, y: 0 } }
    const base = continentOf(line, [['a', 'meadow'], ['meadow', 'b']])
    const { settlement: _, ...meadow } = base.maps.meadow!
    const world = completeZones({ ...base, maps: { ...base.maps, meadow: { ...meadow, safeZone: [], entrance: { x: 1, y: 1 } } }, zones: [testZone('meadow', 'a')] })
    expect(build(world)).not.toThrow()
  })

  it('另有戶外路就建得起來', () => {
    expect(build(throughCave(true))).not.toThrow()
  })

  it('只能穿過地洞，建立失敗', () => {
    expect(build(throughCave(false))).toThrow('獨立場景 cave 是據點之間唯一的通道')
  })

  it('不在戶外的據點夾在中間不算獨立場景', () => {
    const line = { left: { x: 0, y: 0 }, middle: { x: 3, y: 0 }, right: { x: 6, y: 0 } }
    const { outdoors, ...world } = continentOf(line, [['left', 'middle'], ['middle', 'right']])
    const { middle: _, ...rest } = outdoors!
    // 據點之間沒有戶外相接時，切換點就是一般的門。
    expect(build({ ...world, outdoors: rest })).not.toThrow()
  })

  it('沒有戶外的世界不查', () => {
    const { outdoors: _, ...indoor } = throughCave(false)
    expect(build(indoor)).not.toThrow()
  })
})
