import { describe, expect, it } from 'vitest'
import { classes } from '../data/classes'
import { huntId, huntWorld } from '../data/hunts'
import { isWalkable, portalAt, type Tile } from './map'
import { physicalMap, toWorld, withOverland } from './overland'
import { continentLayoutVersion, dungeonLayoutVersion, mineLayoutVersion, parseSave, parseSaveText, relocateLayout, serializeSave, sluiceLayoutVersion, templeLayoutVersion, towerLayoutVersion, type SaveData } from './save'
import { huntGear, loadSaved, oldSave, townSpawn } from './test-old-saves'
import { landing } from './test-places'
import { mapOf } from './world'

// 三張換了格局的圖與玩家是從哪張圖走進來的（工單 04 的 Answer）。
const floors = [['field', 'dungeon'], ['foundry', 'crypt'], ['crypt', 'vault']] as const

/** 舊地圖上的兩種座標：新格局裡碰巧可走（但不是落腳點）與落在牆裡。 */
function oldTiles(from: string, to: string): Record<'walkable' | 'wall', Tile> {
  const map = mapOf(huntWorld, to)
  const at = landing(from, to)
  const all = map.terrain.flatMap((row, y) => row.map((_, x) => ({ x, y })))
  const walkable = all.find(tile => isWalkable(map, tile) && !portalAt(map, tile) && (tile.x !== at.x || tile.y !== at.y))
  const wall = all.find(tile => !isWalkable(map, tile))
  if (!walkable || !wall) throw new Error(`${to} 找不到測試用的格子`)
  return { walkable, wall }
}

function read(save: unknown): SaveData {
  const parsed = parseSave(save, classes, huntGear)
  if (!parsed.ok) throw new Error(`${parsed.reason} ${parsed.detail ?? ''}`)
  return parsed.save
}

const gold = { kind: 'gold', amount: 7 } as const
const moved = (game: ReturnType<typeof loadSaved>) => game.drainEvents().filter(event => event.type === 'dungeon-layout-moved')

describe('舊進度搬到同層入口', () => {
  it.each(floors)('從 %s 走進 %s：舊座標不論可走或在牆裡都到落腳點，只搬一次', (from, to) => {
    for (const old of Object.values(oldTiles(from, to))) {
      const save = read(oldSave({ player: { mapId: to, ...old } }))
      expect(save.player).toEqual({ mapId: to, ...landing(from, to) })
      expect(save.dungeonLayoutVersion).toBe(dungeonLayoutVersion)
      expect(loadSaved(save).snapshot()).toMatchObject({ mapId: to, player: landing(from, to) })
    }
    const walked = { mapId: to, ...oldTiles(from, to).walkable }
    const again = parseSaveText(serializeSave({ ...read(oldSave()), player: walked }), classes, huntGear)
    expect(again).toMatchObject({ ok: true, save: { player: walked } })
  })

  it.each(floors)('%s 通往 %s 的落腳點可走，不是場景切換點也沒有 NPC', (from, to) => {
    const map = mapOf(huntWorld, to)
    const at = landing(from, to)
    expect(isWalkable(map, at)).toBe(true)
    expect(portalAt(map, at)).toBeUndefined()
    expect(map.npcs.filter(npc => npc.at.x === at.x && npc.at.y === at.y)).toEqual([])
  })

  it('野外有兩個通往地城的切換點、南口排在前面時，仍落在指定的北口', () => {
    const field = mapOf(huntWorld, 'field')
    const south = field.portals.filter(portal => portal.to === 'dungeon').at(-1)!
    expect(south.arrival).not.toEqual(landing('field', 'dungeon'))
    const twoGates = { ...huntGear, world: { ...huntGear.world, maps: { ...huntGear.world.maps, field: { ...field, portals: [south, ...field.portals] } } } }

    const parsed = parseSave(oldSave({ player: { mapId: 'dungeon', x: 0, y: 0 } }), classes, twoGates)

    expect(parsed).toMatchObject({ ok: true, save: { player: { mapId: 'dungeon', ...landing('field', 'dungeon') } } })
  })

  it('死在地城、人在爐火鎮：掉落物與記點移到各自那層的入口，保留剩餘時間，不提示', () => {
    const groundItems = floors.map(([from, to], index) => (
      { mapId: to, ...oldTiles(from, to)[index === 0 ? 'walkable' : 'wall'], remainingMs: 100_000 + index, loot: gold }
    ))
    const hearthMark = { mapId: 'crypt', ...oldTiles('foundry', 'crypt').wall }

    const save = read(oldSave({ groundItems, resumeEffects: { buffs: [], cooldowns: [], hearthMark } }))

    expect(save.groundItems).toEqual(floors.map(([from, to], index) => (
      { mapId: to, ...landing(from, to), remainingMs: 100_000 + index, loot: gold }
    )))
    expect(save.resumeEffects?.hearthMark).toEqual({ mapId: 'crypt', ...landing('foundry', 'crypt') })
    expect(save.player).toEqual({ mapId: 'town', ...townSpawn })
    const game = loadSaved(save)
    expect(game.snapshot().hearthMark).toEqual({ mapId: 'crypt', ...landing('foundry', 'crypt') })
    expect(moved(game)).toEqual([])
    expect(game.save(new Date())!.groundItems).toEqual(save.groundItems)
  })

  it('用歸途戒指返回落在該層入口', () => {
    const base = oldSave()
    const equipment = { ...base.inventory.equipment, ring: [{ itemId: 'hearth-ring', enhancement: 0 }, null] }
    const hearthMark = { mapId: 'vault', ...oldTiles('crypt', 'vault').wall }
    const game = loadSaved(read({ ...base, inventory: { ...base.inventory, equipment }, resumeEffects: { buffs: [], cooldowns: [], hearthMark } }))

    expect(game.dispatch({ type: 'hearth-ring', action: 'return' })).toEqual({ ok: true })

    expect(game.snapshot()).toMatchObject({ mapId: 'vault', player: landing('crypt', 'vault') })
  })

  it.each(['field', 'foundry'])('%s 上的角色、地上物品與記點不動，也不提示', mapId => {
    const at = { mapId, ...landing(mapId === 'field' ? 'dungeon' : 'crypt', mapId) }
    const groundItems = [{ ...at, remainingMs: 1000, loot: gold }]

    // 野外另有大陸的搬移；這裡只驗地城那次，所以存檔已帶大陸格局版本。
    const save = read(oldSave({ player: at, groundItems, resumeEffects: { buffs: [], cooldowns: [], hearthMark: at }, continentLayoutVersion }))

    expect(save).toMatchObject({ player: at, groundItems, resumeEffects: { hearthMark: at }, dungeonLayoutVersion })
    expect(moved(loadSaved(save))).toEqual([])
  })

  it('角色被移動時第一次進入世界提示一次，寫出自己的存檔後不再提示', () => {
    const game = loadSaved(read(oldSave({ player: { mapId: 'dungeon', ...oldTiles('field', 'dungeon').wall } })))
    expect(moved(game)).toEqual([{ type: 'dungeon-layout-moved' }])

    const next = game.save(new Date())!

    expect(next.dungeonLayoutVersion).toBe(dungeonLayoutVersion)
    expect(moved(loadSaved(read(JSON.parse(serializeSave(next)))))).toEqual([])
  })

  it('提示事件取走前寫出的存檔仍帶著提示，取走後寫出的就不帶', () => {
    const game = loadSaved(read(oldSave({ player: { mapId: 'dungeon', ...oldTiles('field', 'dungeon').wall } })))
    // 場景還沒載入完就關閉分頁：pagehide 寫出的存檔要留著提示。
    const early = read(JSON.parse(serializeSave(game.save(new Date())!)))
    expect(moved(loadSaved(early))).toEqual([{ type: 'dungeon-layout-moved' }])

    expect(moved(game)).toHaveLength(1)

    const shown = game.save(new Date())!
    expect(shown).not.toHaveProperty('layoutMoveNotice')
    expect(moved(game)).toEqual([])
    expect(moved(loadSaved(read(JSON.parse(serializeSave(shown)))))).toEqual([])
  })

  it.each(floors)('世界資料缺少 %s 走進 %s 的入口時直接丟出錯誤，不默默補上版本', (_, to) => {
    const { entrance: __, ...map } = mapOf(huntWorld, to)
    const broken = { ...huntGear, world: { ...huntGear.world, maps: { ...huntGear.world.maps, [to]: map } } }
    const save = oldSave({ player: { mapId: to, x: 0, y: 0 } })
    const message = `世界資料沒有 ${to} 的入口`
    expect(() => parseSave(save, classes, broken)).toThrow(message)
    // 地圖資料錯誤不能被當成壞掉的 JSON。
    expect(() => parseSaveText(serializeSave(save), classes, broken)).toThrow(message)
  })

  it('座標不在三張地城圖的舊存檔不需要入口，小世界也照常讀入', () => {
    const mapId = 'town'
    const bare = { ...huntGear, world: { ...huntGear.world, maps: {} } }
    expect(parseSave(oldSave({ player: { mapId, x: 1, y: 1 } }), classes, bare)).toMatchObject({ ok: true, save: { player: { mapId, x: 1, y: 1 } } })
  })

  it('首領與化身獵物的重生倒數保留', () => {
    // 化身獵物的倒數以 timerId（獵物的種類 id）為鍵。
    const bossRespawns = { 'dungeon-boss': 400_000, [huntId('knell-knight')]: 50_000 }
    const save = read(oldSave({ player: { mapId: 'vault', x: 0, y: 0 }, bossRespawns }))
    expect(loadSaved(save).save(new Date())!.bossRespawns).toEqual(bossRespawns)
  })

  it('與經驗曲線版本各自獨立判斷', () => {
    const player = { mapId: 'dungeon', ...oldTiles('field', 'dungeon').walkable }
    const veteran = oldSave({ player, dungeonLayoutVersion })
    const character = { ...veteran.character, level: 51, highestLevel: 51, exp: 100 }
    const { experienceCurveVersion: _, ...legacyCurve } = { ...veteran, character }
    const { dungeonLayoutVersion: __, ...both } = legacyCurve

    // 只缺經驗曲線版本：經驗換算，位置不動。
    const curveOnly = read(legacyCurve)
    expect(curveOnly.character.exp).toBeGreaterThan(100)
    expect(curveOnly.player).toEqual(player)
    // 兩個都缺：兩種轉換都生效。
    const old = read(both)
    expect(old.character.exp).toBe(curveOnly.character.exp)
    expect(old.player).toEqual({ mapId: 'dungeon', ...landing('field', 'dungeon') })
    // 只缺地城格局版本：經驗不再換算。
    const { dungeonLayoutVersion: ___, ...layoutOnly } = { ...veteran, character }
    expect(read(layoutOnly).character.exp).toBe(100)
  })

  it('v8 以外照舊拒收', () => {
    expect(parseSave({ ...oldSave(), version: 7 }, classes, huntGear)).toEqual({ ok: false, reason: 'unsupported-version' })
  })

  it('地圖有明確 entrance 時搬移優先使用它，不依賴舊切換點表', () => {
    const customEntrance = oldTiles('field', 'dungeon').walkable
    const customWorld = {
      ...huntGear.world,
      maps: {
        ...huntGear.world.maps,
        dungeon: { ...mapOf(huntWorld, 'dungeon'), entrance: customEntrance },
        field: { ...mapOf(huntWorld, 'field'), portals: [] },
      },
    }
    const save = parseSave(oldSave({ player: { mapId: 'dungeon', ...oldTiles('field', 'dungeon').wall } }), classes, { ...huntGear, world: customWorld })
    expect(save).toMatchObject({ ok: true, save: { player: { mapId: 'dungeon', ...customEntrance }, layoutMoveNotice: true } })
  })

  it('withOverland 會將戶外地圖的 entrance 轉為大陸座標，獨立地圖保持當地座標', () => {
    const marked = {
      ...huntWorld,
      maps: {
        ...huntWorld.maps,
        field: { ...huntWorld.maps.field, entrance: { x: 11, y: 2 } },
      },
    }
    const combined = withOverland(marked)
    expect(combined.maps.field.entrance).toEqual({ x: 11, y: 2 })
    expect(physicalMap(combined, 'field').entrance).toEqual(toWorld(combined, 'field', { x: 11, y: 2 }))
    expect(physicalMap(combined, 'mine').entrance).toEqual(landing('wastes', 'mine'))
    expect(physicalMap(combined, 'shaft').entrance).toEqual(landing('mine', 'shaft'))
    expect(physicalMap(combined, 'core').entrance).toEqual(landing('shaft', 'core'))
    expect(physicalMap(combined, 'temple').entrance).toEqual(landing('canyon', 'temple'))
    expect(physicalMap(combined, 'sluice').entrance).toEqual(landing('dock', 'sluice'))
    expect(physicalMap(combined, 'tower').entrance).toEqual(landing('dock', 'tower'))
  })

  it('relocateLayout 搬移指定地圖組時只對被移動的角色設提示旗標，缺少入口時直接丟錯', () => {
    const base = read(oldSave({ player: { mapId: 'mine', x: 5, y: 5 }, groundItems: [{ mapId: 'core', x: 10, y: 10, remainingMs: 5000, loot: gold }] }))
    relocateLayout(base, huntGear.world, new Set(['mine', 'shaft', 'core']))
    expect(base.player).toEqual({ mapId: 'mine', ...landing('wastes', 'mine') })
    expect(base.groundItems).toEqual([{ mapId: 'core', ...landing('shaft', 'core'), remainingMs: 5000, loot: gold }])
    expect(base.layoutMoveNotice).toBe(true)

    const templeBase = read(oldSave({
      player: { mapId: 'temple', x: 5, y: 5 },
      groundItems: [{ mapId: 'temple', x: 10, y: 10, remainingMs: 5000, loot: gold }],
      resumeEffects: { buffs: [], cooldowns: [], hearthMark: { mapId: 'temple', x: 12, y: 12 } },
    }))
    relocateLayout(templeBase, huntGear.world, new Set(['temple']))
    expect(templeBase.player).toEqual({ mapId: 'temple', ...landing('canyon', 'temple') })
    expect(templeBase.groundItems).toEqual([{ mapId: 'temple', ...landing('canyon', 'temple'), remainingMs: 5000, loot: gold }])
    expect(templeBase.resumeEffects?.hearthMark).toEqual({ mapId: 'temple', ...landing('canyon', 'temple') })
    expect(templeBase.layoutMoveNotice).toBe(true)

    const noTempleEntrance = { ...huntGear.world, maps: { ...huntGear.world.maps, temple: { ...huntGear.world.maps.temple, entrance: undefined } } }
    const templeOther = read(oldSave({ player: { mapId: 'temple', x: 5, y: 5 } }))
    expect(() => relocateLayout(templeOther, noTempleEntrance, new Set(['temple']))).toThrow('世界資料沒有 temple 的入口')

    const noEntrance = { ...huntGear.world, maps: { ...huntGear.world.maps, mine: { ...huntGear.world.maps.mine, entrance: undefined } } }
    const other = read(oldSave({ player: { mapId: 'mine', x: 5, y: 5 } }))
    expect(() => relocateLayout(other, noEntrance, new Set(['mine']))).toThrow('世界資料沒有 mine 的入口')

    const sluiceBase = read(oldSave({
      player: { mapId: 'sluice', x: 5, y: 5 },
      groundItems: [{ mapId: 'sluice', x: 10, y: 10, remainingMs: 5000, loot: gold }],
      resumeEffects: { buffs: [], cooldowns: [], hearthMark: { mapId: 'sluice', x: 12, y: 12 } },
    }))
    relocateLayout(sluiceBase, huntGear.world, new Set(['sluice']))
    expect(sluiceBase.player).toEqual({ mapId: 'sluice', ...landing('dock', 'sluice') })
    expect(sluiceBase.groundItems).toEqual([{ mapId: 'sluice', ...landing('dock', 'sluice'), remainingMs: 5000, loot: gold }])
    expect(sluiceBase.resumeEffects?.hearthMark).toEqual({ mapId: 'sluice', ...landing('dock', 'sluice') })
    expect(sluiceBase.layoutMoveNotice).toBe(true)

    const noSluiceEntrance = { ...huntGear.world, maps: { ...huntGear.world.maps, sluice: { ...huntGear.world.maps.sluice, entrance: undefined } } }
    const sluiceOther = read(oldSave({ player: { mapId: 'sluice', x: 5, y: 5 } }))
    expect(() => relocateLayout(sluiceOther, noSluiceEntrance, new Set(['sluice']))).toThrow('世界資料沒有 sluice 的入口')

    const towerBase = read(oldSave({
      player: { mapId: 'tower', x: 5, y: 5 },
      groundItems: [{ mapId: 'tower', x: 10, y: 10, remainingMs: 5000, loot: gold }],
      resumeEffects: { buffs: [], cooldowns: [], hearthMark: { mapId: 'tower', x: 12, y: 12 } },
    }))
    relocateLayout(towerBase, huntGear.world, new Set(['tower']))
    expect(towerBase.player).toEqual({ mapId: 'tower', ...landing('dock', 'tower') })
    expect(towerBase.groundItems).toEqual([{ mapId: 'tower', ...landing('dock', 'tower'), remainingMs: 5000, loot: gold }])
    expect(towerBase.resumeEffects?.hearthMark).toEqual({ mapId: 'tower', ...landing('dock', 'tower') })
    expect(towerBase.layoutMoveNotice).toBe(true)

    const noTowerEntrance = { ...huntGear.world, maps: { ...huntGear.world.maps, tower: { ...huntGear.world.maps.tower, entrance: undefined } } }
    const towerOther = read(oldSave({ player: { mapId: 'tower', x: 5, y: 5 } }))
    expect(() => relocateLayout(towerOther, noTowerEntrance, new Set(['tower']))).toThrow('世界資料沒有 tower 的入口')
  })
})

const mineFloors = [['wastes', 'mine'], ['mine', 'shaft'], ['shaft', 'core']] as const

function oldMineSave(changes: Partial<SaveData> = {}): SaveData {
  const { mineLayoutVersion: _, ...base } = oldSave({ dungeonLayoutVersion })
  return { ...base, ...changes }
}

describe('熄火礦坑舊進度搬到同層入口', () => {
  it.each(mineFloors)('從 %s 走進 %s：舊座標不論可走或在牆裡都到落腳點，只搬一次', (from, to) => {
    for (const old of Object.values(oldTiles(from, to))) {
      const save = read(oldMineSave({ player: { mapId: to, ...old } }))
      expect(save.player).toEqual({ mapId: to, ...landing(from, to) })
      expect(save.mineLayoutVersion).toBe(mineLayoutVersion)
      expect(save.layoutMoveNotice).toBe(true)
      expect(loadSaved(save).snapshot()).toMatchObject({ mapId: to, player: landing(from, to) })
    }
    const walked = { mapId: to, ...oldTiles(from, to).walkable }
    const again = parseSaveText(serializeSave({ ...read(oldMineSave()), player: walked }), classes, huntGear)
    expect(again).toMatchObject({ ok: true, save: { player: walked } })
  })

  it('死在礦坑、人在爐火鎮：掉落物與記點移到各層入口並保留剩餘時間與首領倒數，不提示', () => {
    const groundItems = mineFloors.map(([from, to], index) => (
      { mapId: to, ...oldTiles(from, to)[index === 0 ? 'walkable' : 'wall'], remainingMs: 200_000 + index, loot: gold }
    ))
    const hearthMark = { mapId: 'shaft', ...oldTiles('mine', 'shaft').wall }
    const bossRespawns = { 'mine-boss': 300_000, [huntId('ivory-quill')]: 60_000 }

    const save = read(oldMineSave({ groundItems, resumeEffects: { buffs: [], cooldowns: [], hearthMark }, bossRespawns }))

    expect(save.groundItems).toEqual(mineFloors.map(([from, to], index) => (
      { mapId: to, ...landing(from, to), remainingMs: 200_000 + index, loot: gold }
    )))
    expect(save.resumeEffects?.hearthMark).toEqual({ mapId: 'shaft', ...landing('mine', 'shaft') })
    expect(save.layoutMoveNotice).toBeUndefined()
    expect(moved(loadSaved(save))).toEqual([])
    expect(loadSaved(save).save(new Date())!.bossRespawns).toEqual(bossRespawns)
  })

  it('與 dungeonLayoutVersion 和 experienceCurveVersion 各自獨立判斷', () => {
    const dungeonTile = { mapId: 'dungeon', ...oldTiles('field', 'dungeon').walkable }
    const mineTile = { mapId: 'mine', ...oldTiles('wastes', 'mine').walkable }

    // 只缺 mineLayoutVersion：地城角色不動，礦坑角色搬到入口。
    const mineOnlyDungeon = read(oldMineSave({ player: dungeonTile }))
    expect(mineOnlyDungeon.player).toEqual(dungeonTile)
    expect(mineOnlyDungeon.layoutMoveNotice).toBeUndefined()
    expect(mineOnlyDungeon.mineLayoutVersion).toBe(mineLayoutVersion)

    const mineOnlyMine = read(oldMineSave({ player: mineTile }))
    expect(mineOnlyMine.player).toEqual({ mapId: 'mine', ...landing('wastes', 'mine') })
    expect(mineOnlyMine.layoutMoveNotice).toBe(true)

    // 只缺 dungeonLayoutVersion（已有 mineLayoutVersion）：礦坑角色不動。
    const dungeonOnlyMine = read(oldSave({ mineLayoutVersion, player: mineTile }))
    expect(dungeonOnlyMine.player).toEqual(mineTile)
    expect(dungeonOnlyMine.layoutMoveNotice).toBeUndefined()
  })
})

function oldTempleSave(changes: Partial<SaveData> = {}): SaveData {
  const { templeLayoutVersion: _, ...base } = oldSave({ dungeonLayoutVersion, mineLayoutVersion })
  return { ...base, ...changes }
}

describe('熄燈聖殿舊進度搬到 1F 入口', () => {
  it('舊座標不論可走、牆內或舊南門 (11, 51) 都搬到 1F 入口，只搬一次', () => {
    for (const old of [...Object.values(oldTiles('canyon', 'temple')), { x: 11, y: 51 }]) {
      const save = read(oldTempleSave({ player: { mapId: 'temple', ...old } }))
      expect(save.player).toEqual({ mapId: 'temple', ...landing('canyon', 'temple') })
      expect(save.templeLayoutVersion).toBe(templeLayoutVersion)
      expect(save.layoutMoveNotice).toBe(true)
      expect(loadSaved(save).snapshot()).toMatchObject({ mapId: 'temple', player: landing('canyon', 'temple') })
    }
    const walked = { mapId: 'temple', ...oldTiles('canyon', 'temple').walkable }
    const again = parseSaveText(serializeSave({ ...read(oldTempleSave()), player: walked }), classes, huntGear)
    expect(again).toMatchObject({ ok: true, save: { player: walked } })
  })

  it('死在聖殿、人在爐火鎮：掉落物與記點移到 1F 入口並保留剩餘時間與首領／獵物倒數，不提示', () => {
    const oldDrop = oldTiles('canyon', 'temple').wall
    const groundItems = [{ mapId: 'temple', ...oldDrop, remainingMs: 180_000, loot: gold }]
    const hearthMark = { mapId: 'temple', x: 12, y: 51 }
    const bossRespawns = { 'temple-boss': 300_000, [huntId('cinder-titan')]: 60_000 }

    const save = read(oldTempleSave({ groundItems, resumeEffects: { buffs: [], cooldowns: [], hearthMark }, bossRespawns }))

    expect(save.groundItems).toEqual([{ mapId: 'temple', ...landing('canyon', 'temple'), remainingMs: 180_000, loot: gold }])
    expect(save.resumeEffects?.hearthMark).toEqual({ mapId: 'temple', ...landing('canyon', 'temple') })
    expect(save.layoutMoveNotice).toBeUndefined()
    expect(moved(loadSaved(save))).toEqual([])
    expect(loadSaved(save).save(new Date())!.bossRespawns).toEqual(bossRespawns)
  })

  it('與 dungeonLayoutVersion、mineLayoutVersion 和 experienceCurveVersion 各自獨立判斷', () => {
    const mineTile = { mapId: 'mine', ...oldTiles('wastes', 'mine').walkable }
    const templeTile = { mapId: 'temple', ...oldTiles('canyon', 'temple').walkable }

    const templeOnlyMine = read(oldTempleSave({ player: mineTile }))
    expect(templeOnlyMine.player).toEqual(mineTile)
    expect(templeOnlyMine.layoutMoveNotice).toBeUndefined()
    expect(templeOnlyMine.templeLayoutVersion).toBe(templeLayoutVersion)

    const templeOnlyTemple = read(oldTempleSave({ player: templeTile }))
    expect(templeOnlyTemple.player).toEqual({ mapId: 'temple', ...landing('canyon', 'temple') })
    expect(templeOnlyTemple.layoutMoveNotice).toBe(true)

    const legacy = oldTempleSave({ player: { mapId: 'temple', x: 11, y: 51 } })
    delete legacy.experienceCurveVersion
    const both = read(legacy)
    expect(both.player).toEqual({ mapId: 'temple', ...landing('canyon', 'temple') })
    expect(both.templeLayoutVersion).toBe(templeLayoutVersion)
    expect(both.layoutMoveNotice).toBe(true)

    const mineOnlyTemple = read(oldMineSave({ templeLayoutVersion, player: templeTile }))
    expect(mineOnlyTemple.player).toEqual(templeTile)
    expect(mineOnlyTemple.layoutMoveNotice).toBeUndefined()
  })
})

function oldSluiceSave(changes: Partial<SaveData> = {}): SaveData {
  const { sluiceLayoutVersion: _, ...base } = oldSave({ dungeonLayoutVersion, mineLayoutVersion, templeLayoutVersion })
  return { ...base, ...changes }
}

describe('逆潮水道舊進度搬到 1F 入口', () => {
  it('舊座標不論可走或牆內都搬到 1F 入口，只搬一次', () => {
    for (const old of Object.values(oldTiles('dock', 'sluice'))) {
      const save = read(oldSluiceSave({ player: { mapId: 'sluice', ...old } }))
      expect(save.player).toEqual({ mapId: 'sluice', ...landing('dock', 'sluice') })
      expect(save.sluiceLayoutVersion).toBe(sluiceLayoutVersion)
      expect(save.layoutMoveNotice).toBe(true)
      expect(loadSaved(save).snapshot()).toMatchObject({ mapId: 'sluice', player: landing('dock', 'sluice') })
    }
    const walked = { mapId: 'sluice', ...oldTiles('dock', 'sluice').walkable }
    const again = parseSaveText(serializeSave({ ...read(oldSluiceSave()), player: walked }), classes, huntGear)
    expect(again).toMatchObject({ ok: true, save: { player: walked } })
  })

  it('死在水道、人在爐火鎮：掉落物與記點移到 1F 入口並保留剩餘時間與首領倒數，不提示', () => {
    const oldDrop = oldTiles('dock', 'sluice').wall
    const groundItems = [{ mapId: 'sluice', ...oldDrop, remainingMs: 180_000, loot: gold }]
    const hearthMark = { mapId: 'sluice', ...oldTiles('dock', 'sluice').walkable }
    const bossRespawns = { 'sluice-boss': 300_000 }

    const save = read(oldSluiceSave({ groundItems, resumeEffects: { buffs: [], cooldowns: [], hearthMark }, bossRespawns }))

    expect(save.groundItems).toEqual([{ mapId: 'sluice', ...landing('dock', 'sluice'), remainingMs: 180_000, loot: gold }])
    expect(save.resumeEffects?.hearthMark).toEqual({ mapId: 'sluice', ...landing('dock', 'sluice') })
    expect(save.layoutMoveNotice).toBeUndefined()
    expect(moved(loadSaved(save))).toEqual([])
    expect(loadSaved(save).save(new Date())!.bossRespawns).toEqual(bossRespawns)
  })

  it('與 dungeonLayoutVersion、mineLayoutVersion、templeLayoutVersion 和 experienceCurveVersion 各自獨立判斷', () => {
    const templeTile = { mapId: 'temple', ...oldTiles('canyon', 'temple').walkable }
    const sluiceTile = { mapId: 'sluice', ...oldTiles('dock', 'sluice').walkable }

    const sluiceOnlyTemple = read(oldSluiceSave({ player: templeTile }))
    expect(sluiceOnlyTemple.player).toEqual(templeTile)
    expect(sluiceOnlyTemple.layoutMoveNotice).toBeUndefined()
    expect(sluiceOnlyTemple.sluiceLayoutVersion).toBe(sluiceLayoutVersion)

    const sluiceOnlySluice = read(oldSluiceSave({ player: sluiceTile }))
    expect(sluiceOnlySluice.player).toEqual({ mapId: 'sluice', ...landing('dock', 'sluice') })
    expect(sluiceOnlySluice.layoutMoveNotice).toBe(true)

    const templeOnlySluice = read(oldTempleSave({ sluiceLayoutVersion, player: sluiceTile }))
    expect(templeOnlySluice.player).toEqual(sluiceTile)
    expect(templeOnlySluice.layoutMoveNotice).toBeUndefined()
  })
})

function oldTowerSave(changes: Partial<SaveData> = {}): SaveData {
  const { towerLayoutVersion: _, ...base } = oldSave({ dungeonLayoutVersion, mineLayoutVersion, templeLayoutVersion, sluiceLayoutVersion })
  return { ...base, ...changes }
}

describe('回燈塔舊進度搬到 1F 入口', () => {
  it('舊座標不論可走或牆內都搬到 1F 入口，只搬一次', () => {
    for (const old of Object.values(oldTiles('dock', 'tower'))) {
      const save = read(oldTowerSave({ player: { mapId: 'tower', ...old } }))
      expect(save.player).toEqual({ mapId: 'tower', ...landing('dock', 'tower') })
      expect(save.towerLayoutVersion).toBe(towerLayoutVersion)
      expect(save.layoutMoveNotice).toBe(true)
      expect(loadSaved(save).snapshot()).toMatchObject({ mapId: 'tower', player: landing('dock', 'tower') })
    }
    const walked = { mapId: 'tower', ...oldTiles('dock', 'tower').walkable }
    const again = parseSaveText(serializeSave({ ...read(oldTowerSave()), player: walked }), classes, huntGear)
    expect(again).toMatchObject({ ok: true, save: { player: walked } })
  })

  it('死在回燈塔、人在引燈港：掉落物與記點移到 1F 入口並保留剩餘時間與首領倒數，不提示', () => {
    const oldDrop = oldTiles('dock', 'tower').wall
    const groundItems = [{ mapId: 'tower', ...oldDrop, remainingMs: 180_000, loot: gold }]
    const hearthMark = { mapId: 'tower', ...oldTiles('dock', 'tower').walkable }
    const bossRespawns = { 'tower-boss': 300_000 }

    const save = read(oldTowerSave({ groundItems, resumeEffects: { buffs: [], cooldowns: [], hearthMark }, bossRespawns }))

    expect(save.groundItems).toEqual([{ mapId: 'tower', ...landing('dock', 'tower'), remainingMs: 180_000, loot: gold }])
    expect(save.resumeEffects?.hearthMark).toEqual({ mapId: 'tower', ...landing('dock', 'tower') })
    expect(save.layoutMoveNotice).toBeUndefined()
    expect(moved(loadSaved(save))).toEqual([])
    const newDrops = [{ ...hearthMark, remainingMs: 1000, loot: gold }]
    const again = parseSaveText(serializeSave({ ...save, groundItems: newDrops, resumeEffects: { buffs: [], cooldowns: [], hearthMark } }), classes, huntGear)
    expect(again).toMatchObject({ ok: true, save: { groundItems: newDrops, resumeEffects: { hearthMark } } })
    expect(loadSaved(save).save(new Date())!.bossRespawns).toEqual(bossRespawns)
  })

  it('與 dungeonLayoutVersion、mineLayoutVersion、templeLayoutVersion、sluiceLayoutVersion 和 experienceCurveVersion 各自獨立判斷', () => {
    const sluiceTile = { mapId: 'sluice', ...oldTiles('dock', 'sluice').walkable }
    const towerTile = { mapId: 'tower', ...oldTiles('dock', 'tower').walkable }

    const towerOnlySluice = read(oldTowerSave({ player: sluiceTile }))
    expect(towerOnlySluice.player).toEqual(sluiceTile)
    expect(towerOnlySluice.layoutMoveNotice).toBeUndefined()
    expect(towerOnlySluice.towerLayoutVersion).toBe(towerLayoutVersion)

    const towerOnlyTower = read(oldTowerSave({ player: towerTile }))
    expect(towerOnlyTower.player).toEqual({ mapId: 'tower', ...landing('dock', 'tower') })
    expect(towerOnlyTower.layoutMoveNotice).toBe(true)

    const sluiceOnlyTower = read(oldSluiceSave({ towerLayoutVersion, player: towerTile }))
    expect(sluiceOnlyTower.player).toEqual(towerTile)
    expect(sluiceOnlyTower.layoutMoveNotice).toBeUndefined()
  })
})
