import { describe, expect, it } from 'vitest'
import { createGame } from './game'
import { parseMap } from './map'
import { mulberry32 } from './random'
import { parseSave, parseSaveText, saveVersion, serializeSave, type SaveData } from './save'
import { createGameWithInventory, gameOptionsOf, gearData, noGear, saveGear, singleMapWorld, testClasses, testItems, testSkills, wardenPoints, wearing } from './test-support'

const savedAt = new Date('2026-12-14T00:00:00.000Z')
const map = parseMap(['..........'], { x: 0, y: 0 })
const entry = (itemId: string, enhancement: number, quantity = 1) => ({ itemId, enhancement, quantity })

const load = (save: SaveData) => createGame({ world: singleMapWorld(map), random: mulberry32(1), monsterKinds: {}, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save })

/** 背包、身上（兩個戒指）、倉庫與地上都有帶強化階的實例的遊戲。 */
function richGame() {
  const game = createGameWithInventory(map, {
    gold: 9,
    pack: [entry('sword', 3), entry('blade', 5), entry('potion', 0, 3)],
    ...wearing({ weapon: { itemId: 'sword', enhancement: 6 }, body: { itemId: 'vest', enhancement: 2 }, ring: ['ringA', 'ringB'] }),
  }, { storage: [entry('sword', 4), entry('potion', 0, 2)] })
  game.dispatch({ type: 'drop', itemId: 'blade', enhancement: 5 })
  return game
}

const validSave = () => {
  const save = richGame().save(savedAt)
  if (!save) throw new Error('已建角的遊戲應該能存檔')
  return save
}

describe('存檔：道具實例與經驗復原', () => {
  it('版本是 8（同伴階段新增傭兵、形態與 16 格快捷欄；道具實例與經驗復原沿用）', () => {
    expect(saveVersion).toBe(8)
  })

  it('存出再讀入：背包、身上（含兩個戒指）、倉庫與地上道具的強化階都原樣讀回', () => {
    const game = richGame()
    const parsed = parseSaveText(serializeSave(game.save(savedAt) as SaveData), testClasses, saveGear)
    if (!parsed.ok) throw new Error('存檔應該能讀回')

    expect(parsed.save.inventory).toEqual({
      gold: 9,
      pack: [entry('sword', 3), entry('potion', 0, 3)],
      equipment: { ...noGear.equipment, weapon: [{ itemId: 'sword', enhancement: 6 }], body: [{ itemId: 'vest', enhancement: 2 }], ring: [{ itemId: 'ringA', enhancement: 0 }, { itemId: 'ringB', enhancement: 0 }] },
      ammo: null,
    })
    expect(parsed.save.storage).toEqual([entry('sword', 4), entry('potion', 0, 2)])
    expect(parsed.save.groundItems).toEqual([{ mapId: 'main', x: 0, y: 0, remainingMs: 60_000, loot: { kind: 'item', itemId: 'blade', enhancement: 5, quantity: 1 } }])
    const loaded = load(parsed.save)
    expect(loaded.snapshot().inventory).toEqual(game.snapshot().inventory)
    expect(loaded.snapshot().storage).toEqual(game.snapshot().storage)
    expect(loaded.snapshot().groundItems).toEqual(game.snapshot().groundItems)
    expect(loaded.snapshot().inventory.equipment).toMatchObject({ weapon: [{ id: 'sword', enhancement: 6 }], body: [{ id: 'vest', enhancement: 2 }], ring: [{ id: 'ringA' }, { id: 'ringB' }] })
    expect(loaded.snapshot().character?.derived).toMatchObject({ meleeDamage: 25, defense: 6 + 3 + 2 + 1 })
    expect(loaded.save(savedAt)).toEqual(game.save(savedAt))
  })

  it('新角色只接續共用倉庫，建角前無存檔，建角後仍保有原來的強化裝備和堆疊', () => {
    const game = createGame({ ...gameOptionsOf(map, {}), sharedStorage: validSave().storage })
    expect(game.save(savedAt)).toBeNull()
    expect(game.dispatch({ type: 'create-character', classId: 'warden', name: '若雨', points: wardenPoints })).toEqual({ ok: true })
    const saved = game.save(savedAt)
    if (!saved) throw new Error('已建角的遊戲應該能存檔')
    expect(saved.inventory).toEqual({ gold: 0, pack: [], ...noGear })
    expect(saved.storage).toEqual([entry('sword', 4), entry('potion', 0, 2)])
    const loaded = createGame({ ...gameOptionsOf(map, {}), save: saved, sharedStorage: [] })
    expect(loaded.snapshot().storage).toMatchObject([
      { item: { id: 'sword', enhancement: 4 }, quantity: 1 },
      { item: { id: 'potion', enhancement: 0 }, quantity: 2 },
    ])
  })

  it('背包與倉庫的強化階缺省視為 0', () => {
    const save = { ...validSave(), inventory: { gold: 0, pack: [{ itemId: 'sword', quantity: 1 }], ...noGear }, storage: [{ itemId: 'blade', quantity: 1 }], groundItems: [] }

    const parsed = parseSave(JSON.parse(JSON.stringify(save)), testClasses, saveGear)

    if (!parsed.ok) throw new Error('缺省強化階的存檔應該通過')
    expect(parsed.save.inventory.pack).toEqual([entry('sword', 0)])
    expect(parsed.save.storage).toEqual([entry('blade', 0)])
  })

  it('強化階是負數或非整數：整筆拒絕並指出欄位（背包、身上、倉庫、地上）', () => {
    const save = validSave()
    const rejects = (changed: object) => parseSave({ ...save, ...changed }, testClasses, saveGear)
    const pack = (enhancement: number) => ({ inventory: { ...save.inventory, pack: [entry('sword', enhancement)] } })
    const cell = (enhancement: number) => ({ inventory: { ...save.inventory, equipment: { ...save.inventory.equipment, weapon: [{ itemId: 'sword', enhancement }] } } })
    const ground = (enhancement: number) => ({ groundItems: [{ mapId: 'main', x: 0, y: 0, remainingMs: 5000, loot: { kind: 'item', itemId: 'sword', enhancement, quantity: 1 } }] })

    for (const bad of [-1, 1.5]) {
      expect(rejects(pack(bad))).toEqual({ ok: false, reason: 'invalid-structure', detail: 'inventory.pack.0.enhancement' })
      expect(rejects(cell(bad))).toEqual({ ok: false, reason: 'invalid-structure', detail: 'inventory.equipment.weapon.0.enhancement' })
      expect(rejects({ storage: [entry('sword', bad)] })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'storage.0.enhancement' })
      expect(rejects(ground(bad))).toEqual({ ok: false, reason: 'invalid-structure', detail: 'groundItems.0.loot.enhancement' })
    }
  })

  it('堆疊型道具帶強化階大於 0：整筆拒絕（背包、倉庫、地上）；強化階 0 通過', () => {
    const save = validSave()
    const rejects = (changed: object) => parseSave({ ...save, ...changed }, testClasses, saveGear)

    expect(rejects({ inventory: { ...save.inventory, pack: [entry('potion', 1, 2)] } })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'inventory.pack.0.enhancement' })
    expect(rejects({ storage: [entry('arrow', 2, 5)] })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'storage.0.enhancement' })
    expect(rejects({ groundItems: [{ mapId: 'main', x: 0, y: 0, remainingMs: 5000, loot: { kind: 'item', itemId: 'shell', enhancement: 1, quantity: 1 } }] })).toEqual({ ok: false, reason: 'invalid-structure', detail: 'groundItems.0.loot.enhancement' })
    expect(rejects({ inventory: { ...save.inventory, pack: [entry('potion', 0, 2)] } })).toMatchObject({ ok: true })
  })

  it('既有版本 8 的 +10 武器載入後套用新加成，存回仍只記階數', () => {
    const inventory = { gold: 0, pack: [], ...wearing({ weapon: { itemId: 'blade', enhancement: 10 } }) }
    const parsed = parseSaveText(JSON.stringify({ ...validSave(), version: 8, inventory }), testClasses, saveGear)
    if (!parsed.ok) throw new Error('版本 8 的存檔應該能讀回')
    const game = load(parsed.save)
    expect(game.snapshot().character?.derived.meleeDamage).toBe(64)
    expect(game.save(savedAt)?.inventory).toEqual(inventory)
  })

  it('強化階超過資料上限載入時夾到上限；掛在不可強化的欄位或道具上歸零；不拒絕整筆', () => {
    const base = validSave()
    const save: SaveData = {
      ...base,
      inventory: {
        gold: 0,
        pack: [entry('sword', 99), entry('ringA', 4)],
        ...wearing({ weapon: { itemId: 'blade', enhancement: 12 }, necklace: { itemId: 'charm', enhancement: 2 }, ring: [{ itemId: 'ringA', enhancement: 3 }, { itemId: 'ringB', enhancement: 1 }] }),
      },
      storage: [entry('vest', 11), entry('charm', 5)],
      groundItems: [{ mapId: 'main', x: 1, y: 0, remainingMs: 5000, loot: { kind: 'item', itemId: 'cap', enhancement: 40, quantity: 1 } }, { mapId: 'main', x: 2, y: 0, remainingMs: 5000, loot: { kind: 'item', itemId: 'ringB', enhancement: 6, quantity: 1 } }],
    }

    expect(parseSave(JSON.parse(JSON.stringify(save)), testClasses, saveGear)).toMatchObject({ ok: true })
    const loaded = load(save).snapshot()

    expect(loaded.inventory.pack.map(({ item }) => [item.id, item.enhancement])).toEqual([['sword', 10], ['ringA', 0]])
    expect(loaded.inventory.equipment).toMatchObject({ weapon: [{ id: 'blade', enhancement: 10, bonuses: { weaponAttack: 49 } }], necklace: [{ id: 'charm', enhancement: 0 }], ring: [{ id: 'ringA', enhancement: 0 }, { id: 'ringB', enhancement: 0 }] })
    expect(loaded.storage.map(({ item }) => [item.id, item.enhancement])).toEqual([['vest', 10], ['charm', 0]])
    expect(loaded.groundItems.map(({ loot }) => loot.kind === 'item' && loot.enhancement)).toEqual([10, 0])
  })

  it('版本 3 的字面樣本（身上欄位是道具 id 字串）與更早的版本一律被拒為 unsupported-version，不遷移', () => {
    const version3 = '{"version": 3, "inventory": {"gold": 0, "pack": [{"itemId": "sword", "quantity": 1}], "equipment": {"weapon": ["sword"], "ring": [null, null]}, "ammo": null}}'

    expect(parseSaveText(version3, testClasses, saveGear)).toEqual({ ok: false, reason: 'unsupported-version' })
    expect(parseSaveText(version3.replace('"version": 3', '"version": 2'), testClasses, saveGear)).toEqual({ ok: false, reason: 'unsupported-version' })
    expect(parseSave({ ...validSave(), version: 3 }, testClasses, saveGear)).toEqual({ ok: false, reason: 'unsupported-version' })
  })
})
