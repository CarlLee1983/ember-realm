import { describe, expect, it } from 'vitest'
import { classes } from '../data/classes'
import { huntId, huntWorld } from '../data/hunts'
import { isWalkable, portalAt, type Tile } from './map'
import { toWorld } from './overland'
import { continentLayoutVersion, parseSave, parseSaveText, serializeSave, templeLayoutVersion, type SaveData } from './save'
import { huntGear, huntScene, loadSaved, oldSave, townSpawn } from './test-old-saves'
import { landing } from './test-places'
import { mapOf } from './world'

// 改版重畫了野外輪廓的圖（spec「舊進度」）。
const relaid = ['field', 'highlands', 'wastes', 'marsh', 'canyon', 'shoal', 'dock']

/** 期望的入口一律從地圖資料查：這些圖還在重畫。 */
function entranceOf(mapId: string): Tile {
  const { entrance } = mapOf(huntWorld, mapId)
  if (!entrance) throw new Error(`${mapId} 沒有入口`)
  return entrance
}

/** 舊地圖上的兩種座標：新輪廓裡碰巧可走（但不是入口）與走不到。 */
function oldTiles(mapId: string): Record<'walkable' | 'wall', Tile> {
  const map = mapOf(huntWorld, mapId)
  // 據點沒有指定入口。
  const at = map.entrance
  const all = map.terrain.flatMap((row, y) => row.map((_, x) => ({ x, y })))
  const walkable = all.find(tile => isWalkable(map, tile) && !portalAt(map, tile) && (tile.x !== at?.x || tile.y !== at.y))
  const wall = all.find(tile => !isWalkable(map, tile))
  if (!walkable || !wall) throw new Error(`${mapId} 找不到測試用的格子`)
  return { walkable, wall }
}

function read(save: unknown): SaveData {
  const parsed = parseSave(save, classes, huntGear)
  if (!parsed.ok) throw new Error(`${parsed.reason} ${parsed.detail ?? ''}`)
  return parsed.save
}

const gold = { kind: 'gold', amount: 7 } as const
const noEffects = { buffs: [], cooldowns: [] }
const notices = (game: ReturnType<typeof loadSaved>) =>
  game.drainEvents().filter(event => event.type === 'continent-layout-moved' || event.type === 'dungeon-layout-moved')
const moved = [{ type: 'continent-layout-moved' }]
const inField = () => ({ mapId: 'field', ...oldTiles('field').walkable })

describe('舊進度搬到大陸', () => {
  it.each(relaid)('%s：舊座標不論可走與否都到該區入口，只搬一次', mapId => {
    for (const old of Object.values(oldTiles(mapId))) {
      const save = read(oldSave({ player: { mapId, ...old } }))
      expect(save.player).toEqual({ mapId, ...entranceOf(mapId) })
      expect(save.continentLayoutVersion).toBe(continentLayoutVersion)
      const game = loadSaved(save)
      expect(game.snapshot()).toMatchObject({ mapId, player: toWorld(huntScene, mapId, entranceOf(mapId)) })
      expect(notices(game)).toEqual(moved)
    }
    const walked = { mapId, ...oldTiles(mapId).walkable }
    const again = parseSaveText(serializeSave({ ...read(oldSave()), player: walked }), classes, huntGear)
    expect(again).toMatchObject({ ok: true, save: { player: walked } })
  })

  it('野外的入口是爐火鎮南門外', () => {
    expect(entranceOf('field')).toEqual(landing('town', 'field'))
  })

  it.each(relaid)('%s 的記點移到入口後仍合法，歸途戒指送到那裡', mapId => {
    const base = oldSave()
    const equipment = { ...base.inventory.equipment, ring: [{ itemId: 'hearth-ring', enhancement: 0 }, null] }
    const hearthMark = { mapId, ...oldTiles(mapId).wall }
    const save = read({ ...base, inventory: { ...base.inventory, equipment }, resumeEffects: { ...noEffects, hearthMark } })
    const game = loadSaved(save)

    expect(game.snapshot().hearthMark).toEqual({ mapId, ...entranceOf(mapId) })
    expect(notices(game)).toEqual([])
    expect(game.dispatch({ type: 'hearth-ring', action: 'return' })).toEqual({ ok: true })
    expect(game.snapshot()).toMatchObject({ mapId, player: toWorld(huntScene, mapId, entranceOf(mapId)) })
  })

  it('人在爐火鎮、只有掉落物在野外：移到各區入口、保留剩餘時間，不提示', () => {
    const groundItems = relaid.map((mapId, index) => (
      { mapId, ...oldTiles(mapId)[index === 0 ? 'walkable' : 'wall'], remainingMs: 100_000 + index, loot: gold }
    ))

    const save = read(oldSave({ groundItems }))

    expect(save.groundItems).toEqual(relaid.map((mapId, index) => ({ mapId, ...entranceOf(mapId), remainingMs: 100_000 + index, loot: gold })))
    expect(save.player).toEqual({ mapId: 'town', ...townSpawn })
    const game = loadSaved(save)
    expect(notices(game)).toEqual([])
    expect(game.save(new Date())!.groundItems).toEqual(save.groundItems)
  })

  it.each(['town', 'ferry', 'keep', 'port', 'foundry', 'temple'])('%s 是據點或獨立場景：角色、地上物品與記點不動，也不提示', mapId => {
    const at = { mapId, ...oldTiles(mapId).walkable }
    const groundItems = [{ ...at, remainingMs: 1000, loot: gold }]

    const save = read(oldSave({ templeLayoutVersion, player: at, groundItems, resumeEffects: { ...noEffects, hearthMark: at } }))

    expect(save).toMatchObject({ player: at, groundItems, resumeEffects: { hearthMark: at }, continentLayoutVersion })
    expect(notices(loadSaved(save))).toEqual([])
  })

  it('提示事件取走前寫出的存檔仍帶著提示，取走後寫出的就不帶', () => {
    const game = loadSaved(read(oldSave({ player: inField() })))
    // 場景還沒載入完就關閉分頁：pagehide 寫出的存檔要留著提示。
    const early = read(JSON.parse(serializeSave(game.save(new Date())!)))
    expect(early.continentLayoutVersion).toBe(continentLayoutVersion)
    expect(notices(loadSaved(early))).toEqual(moved)

    expect(notices(game)).toEqual(moved)

    const shown = game.save(new Date())!
    expect(shown).not.toHaveProperty('continentMoveNotice')
    expect(notices(loadSaved(read(JSON.parse(serializeSave(shown)))))).toEqual([])
  })

  it('新遊戲寫出的存檔帶大陸格局版本，讀回不搬', () => {
    const fresh = loadSaved(read(oldSave())).save(new Date())!
    expect(fresh.continentLayoutVersion).toBe(continentLayoutVersion)
    const walked = { ...fresh, player: inField() }
    expect(read(JSON.parse(serializeSave(walked))).player).toEqual(walked.player)
  })

  it('同時缺地城與大陸格局版本：地城角色仍落在北口，野外的掉落物到野外入口，只提示地城', () => {
    const groundItems = [{ ...inField(), remainingMs: 5000, loot: gold }]

    const save = read(oldSave({ player: { mapId: 'dungeon', x: 0, y: 0 }, groundItems }))

    expect(save.player).toEqual({ mapId: 'dungeon', ...landing('field', 'dungeon') })
    expect(save.groundItems).toEqual([{ mapId: 'field', ...entranceOf('field'), remainingMs: 5000, loot: gold }])
    expect(notices(loadSaved(save))).toEqual([{ type: 'dungeon-layout-moved' }])
  })

  it('已有地城格局版本的存檔只搬大陸，地城座標不動；經驗曲線版本也各自判斷', () => {
    const { dungeonLayoutVersion } = read(oldSave())
    const dungeon = { mapId: 'dungeon', ...oldTiles('dungeon').walkable }
    const groundItems = [{ ...dungeon, remainingMs: 5000, loot: gold }]
    const veteran = oldSave({ player: inField(), groundItems, dungeonLayoutVersion })
    const character = { ...veteran.character, level: 51, highestLevel: 51, exp: 100 }
    const { experienceCurveVersion: _, ...legacyCurve } = { ...veteran, character }

    const save = read(legacyCurve)

    expect(save.player).toEqual({ mapId: 'field', ...entranceOf('field') })
    expect(save.groundItems).toEqual(groundItems)
    expect(save.character.exp).toBeGreaterThan(100)
    // 只缺大陸格局版本：經驗不再換算。
    expect(read({ ...veteran, character }).character.exp).toBe(100)
  })

  it('等級、裝備、任務、到訪據點、下樓口與重生倒數保留，存出再讀入一致', () => {
    const base = oldSave()
    const quest = Object.keys(base.quests)[0] ?? 'warden-marsh-vigil'
    const bossRespawns = { 'deep-field-boss': 100_000, [huntId('knell-knight')]: 50_000 }
    const save = read(oldSave({
      player: inField(), quests: { ...base.quests, [quest]: { state: 'done' } },
      visitedSettlements: ['ember-hearth', 'ember-ferry'], foundStairs: ['dungeon'], bossRespawns,
    }))
    const next = loadSaved(save).save(new Date())!

    expect(next.character).toMatchObject({ level: base.character.level, exp: base.character.exp })
    expect(next.inventory.equipment).toEqual(base.inventory.equipment)
    expect(next.quests).toEqual(save.quests)
    expect(next.visitedSettlements).toEqual(['ember-hearth', 'ember-ferry'])
    expect(next.foundStairs).toEqual(['dungeon'])
    expect(next.bossRespawns).toEqual(bossRespawns)
    expect(read(JSON.parse(serializeSave(next)))).toEqual(next)
  })

  it.each(relaid)('世界資料缺少 %s 的入口時直接丟出錯誤，不默默補上版本', mapId => {
    const { entrance: _, ...map } = mapOf(huntWorld, mapId)
    const broken = { ...huntGear, world: { ...huntGear.world, maps: { ...huntGear.world.maps, [mapId]: map } } }
    expect(() => parseSave(oldSave({ player: { mapId, x: 0, y: 0 } }), classes, broken)).toThrow(`世界資料沒有 ${mapId} 的入口`)
  })
})
