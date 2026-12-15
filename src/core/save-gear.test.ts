import { describe, expect, it } from 'vitest'
import { createGame } from './game'
import { parseMap } from './map'
import { parseSave, type SaveData } from './save'
import { createGameWithInventory, gearData, noGear, saveGear, singleMapWorld, testClasses, testItems, testSkills, wearing } from './test-support'
import { mulberry32 } from './random'

const savedAt = new Date('2026-12-14T03:04:05.000Z')
const map = parseMap(['.....'], { x: 0, y: 0 })

/** 守爐衛 1 級 HP 110、MP 34；活力護符（項鍊）加 HP 上限 20、MP 上限 10。 */
const withAmulet = { gold: 0, pack: [], ...wearing({ necklace: 'vitalAmulet' }) }
const full = { character: { hp: 130, mp: 44 } }

const reload = (save: SaveData) => createGame({ world: singleMapWorld(map), random: mulberry32(1), monsterKinds: {}, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save })
const savedWith = (inventory: SaveData['inventory']): SaveData => {
  const save = createGameWithInventory(map, inventory, full).save(savedAt)
  if (!save) throw new Error('已建角的遊戲應該能存檔')
  return save
}

describe('裝備的 HP／MP 上限加成', () => {
  it('穿上併入衍生數值（含背包的穿戴預覽），卸下時目前 HP／MP 夾到新上限，再穿上不補血', () => {
    const game = createGameWithInventory(map, { gold: 0, pack: [{ itemId: 'vitalAmulet', quantity: 1 }], ...noGear }, {})
    expect(game.snapshot().inventory.pack[0]?.statsIfEquipped).toMatchObject({ hpMax: 130, mpMax: 44 })

    game.dispatch({ type: 'equip', itemId: 'vitalAmulet', slot: 'necklace' })
    expect(game.snapshot().character?.derived).toMatchObject({ hpMax: 130, mpMax: 44 })
    expect(game.snapshot().character).toMatchObject({ hp: 110, mp: 34 })
  })

  it('穿著時滿血 130／44，卸下後夾回 110／34', () => {
    const game = createGameWithInventory(map, withAmulet, full)
    expect(game.snapshot().character).toMatchObject({ hp: 130, mp: 44 })

    game.dispatch({ type: 'unequip', slot: 'necklace' })

    expect(game.snapshot().character).toMatchObject({ hp: 110, mp: 34 })
    expect(game.snapshot().character?.derived).toMatchObject({ hpMax: 110, mpMax: 34 })
  })
})

describe('存檔驗證與讀入的 HP／MP 上限含裝備加成', () => {
  it('穿著活力護符的滿血存檔通過驗證、存出再讀入數值不變', () => {
    const save = savedWith(withAmulet)

    const parsed = parseSave(JSON.parse(JSON.stringify(save)), testClasses, saveGear)
    if (!parsed.ok) throw new Error('合法存檔不該被拒')

    expect(reload(parsed.save).snapshot().character).toMatchObject({ hp: 130, mp: 44 })
  })

  it('超過「職業上限加裝備加成」仍被拒；沒穿護符時 130 也超過', () => {
    const save = savedWith(withAmulet)
    const bare = { ...save, inventory: { ...save.inventory, equipment: wearing({}).equipment } }

    expect(parseSave({ ...save, character: { ...save.character, hp: 131 } }, testClasses, saveGear)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'character.hp' })
    expect(parseSave({ ...save, character: { ...save.character, mp: 45 } }, testClasses, saveGear)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'character.mp' })
    expect(parseSave(bare, testClasses, saveGear)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'character.hp' })
  })

  it('護符放在不屬於它的欄位（讀入時丟掉）：HP／MP 讀入時夾到實際上限', () => {
    const save = savedWith(withAmulet)
    const misplaced = { ...save, inventory: { ...save.inventory, equipment: wearing({ body: 'vitalAmulet' }).equipment } }

    const loaded = reload(misplaced)

    expect(loaded.snapshot().character).toMatchObject({ hp: 110, mp: 34 })
  })
})

describe('彈藥欄數量讀入時夾到堆疊上限', () => {
  it('超過上限的存檔（手改或資料調降）讀入後夾到上限，不超過的不動', () => {
    const arrows = (itemId: string, quantity: number) => createGameWithInventory(map, { gold: 0, pack: [], ...wearing({}, { itemId, quantity }) }, {}).snapshot().inventory.ammo?.quantity

    expect(arrows('arrow', 700)).toBe(500)
    expect(arrows('fineArrow', 150)).toBe(100)
    expect(arrows('fineArrow', 60)).toBe(60)
  })
})
