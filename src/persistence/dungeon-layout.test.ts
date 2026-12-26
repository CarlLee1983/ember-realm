import { expect, it } from 'vitest'
import { dungeonLayoutVersion, mineLayoutVersion, serializeSave, sluiceLayoutVersion, templeLayoutVersion, type SaveData } from '../core/save'
import { huntGear, loadSaved, oldSave } from '../core/test-old-saves'
import { landing } from '../core/test-places'
import { classes } from '../data/classes'
import { createSaveStore, rosterStorageKey, saveStorageKey, type SaveStore } from './save-store'

const entrance = { mapId: 'dungeon', ...landing('field', 'dungeon') }

function memoryStorage(entries: Record<string, string> = {}) {
  const items = new Map(Object.entries(entries))
  return { items, getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) }
}

/** 改版前留在地城 1F 的角色。 */
function oldHero(name: string): SaveData {
  const base = oldSave()
  return { ...base, character: { ...base.character, name }, player: { mapId: 'dungeon', x: 0, y: 0 } }
}

function oldRoster() {
  const [first, second] = [oldHero('甲'), oldHero('乙')].map(({ storage: _, ...save }) => save)
  return JSON.stringify({
    format: 'ember-realm-roster', version: 1, revision: 3, selected: 'hero-1',
    characters: [{ id: 'hero-1', save: first }, { id: 'hero-2', save: second }], storage: [],
  })
}

/** 選角進入世界、拿到提示事件，再寫出這個角色的存檔。 */
function play(store: SaveStore, name: string) {
  const save = store.choose(store.roster().findIndex(hero => hero.character.name === name))!
  const game = loadSaved(save)
  const notices = game.drainEvents().filter(event => event.type === 'dungeon-layout-moved').length
  expect(game.snapshot()).toMatchObject({ mapId: 'dungeon', player: landing('field', 'dungeon') })
  store.write(game.save(new Date(0))!)
  return notices
}

function eachSeesOwnNoticeOnce(storage: ReturnType<typeof memoryStorage>) {
  const open = () => createSaveStore(storage, classes, huntGear)
  expect(play(open(), '甲')).toBe(1)
  expect(play(open(), '乙')).toBe(1)
  expect(play(open(), '甲')).toBe(0)
  expect(play(open(), '乙')).toBe(0)
  expect(open().roster().map(save => save.player)).toEqual([entrance, entrance])
}

it('舊名冊：先玩甲並存檔、重新載入後才選乙，乙仍看得到自己的提示，看過就不重複', () => {
  eachSeesOwnNoticeOnce(memoryStorage({ [rosterStorageKey]: oldRoster() }))
})

it('匯入舊的多角色名冊得到同樣結果', () => {
  const storage = memoryStorage()
  expect(createSaveStore(storage, classes, huntGear).importText(oldRoster()).ok).toBe(true)
  eachSeesOwnNoticeOnce(storage)
})

it('匯入舊的單角色備份得到同樣結果', () => {
  const storage = memoryStorage()
  expect(createSaveStore(storage, classes, huntGear).importText(serializeSave(oldHero('甲'))).ok).toBe(true)
  const open = () => createSaveStore(storage, classes, huntGear)
  expect(storage.items.has(saveStorageKey)).toBe(true)
  expect(play(open(), '甲')).toBe(1)
  expect(play(open(), '甲')).toBe(0)
})

it('礦坑舊名冊：先玩甲並存檔、重新載入後才選乙，乙仍看得到自己的提示，看過就不重複', () => {
  const mineEntrance = { mapId: 'mine', ...landing('wastes', 'mine') }
  const oldMineHero = (name: string): SaveData => {
    const { mineLayoutVersion: _, ...base } = oldSave({ dungeonLayoutVersion })
    return { ...base, character: { ...base.character, name }, player: { mapId: 'mine', x: 0, y: 0 } }
  }
  const [first, second] = [oldMineHero('甲'), oldMineHero('乙')].map(({ storage: _, ...save }) => save)
  const roster = JSON.stringify({
    format: 'ember-realm-roster', version: 1, revision: 3, selected: 'hero-1',
    characters: [{ id: 'hero-1', save: first }, { id: 'hero-2', save: second }], storage: [],
  })
  const storage = memoryStorage({ [rosterStorageKey]: roster })
  const open = () => createSaveStore(storage, classes, huntGear)
  const playMine = (store: SaveStore, name: string) => {
    const save = store.choose(store.roster().findIndex(hero => hero.character.name === name))!
    const game = loadSaved(save)
    const notices = game.drainEvents().filter(event => event.type === 'dungeon-layout-moved').length
    expect(game.snapshot()).toMatchObject({ mapId: 'mine', player: landing('wastes', 'mine') })
    store.write(game.save(new Date(0))!)
    return notices
  }
  expect(playMine(open(), '甲')).toBe(1)
  expect(playMine(open(), '乙')).toBe(1)
  expect(playMine(open(), '甲')).toBe(0)
  expect(playMine(open(), '乙')).toBe(0)
  expect(open().roster().map(save => save.player)).toEqual([mineEntrance, mineEntrance])
})

it('聖殿舊名冊：先玩甲並存檔、重新載入後才選乙，乙仍看得到自己的提示，看過就不重複', () => {
  const templeEntrance = { mapId: 'temple', ...landing('canyon', 'temple') }
  const oldTempleHero = (name: string): SaveData => {
    const { templeLayoutVersion: _, ...base } = oldSave({ dungeonLayoutVersion, mineLayoutVersion })
    return { ...base, character: { ...base.character, name }, player: { mapId: 'temple', x: 0, y: 0 } }
  }
  const [first, second] = [oldTempleHero('甲'), oldTempleHero('乙')].map(({ storage: _, ...save }) => save)
  const roster = JSON.stringify({
    format: 'ember-realm-roster', version: 1, revision: 3, selected: 'hero-1',
    characters: [{ id: 'hero-1', save: first }, { id: 'hero-2', save: second }], storage: [],
  })
  const storage = memoryStorage({ [rosterStorageKey]: roster })
  const open = () => createSaveStore(storage, classes, huntGear)
  const playTemple = (store: SaveStore, name: string) => {
    const save = store.choose(store.roster().findIndex(hero => hero.character.name === name))!
    const game = loadSaved(save)
    const notices = game.drainEvents().filter(event => event.type === 'dungeon-layout-moved').length
    expect(game.snapshot()).toMatchObject({ mapId: 'temple', player: landing('canyon', 'temple') })
    store.write(game.save(new Date(0))!)
    return notices
  }
  expect(playTemple(open(), '甲')).toBe(1)
  expect(playTemple(open(), '乙')).toBe(1)
  expect(playTemple(open(), '甲')).toBe(0)
  expect(playTemple(open(), '乙')).toBe(0)
  expect(open().roster().map(save => save.player)).toEqual([templeEntrance, templeEntrance])
})

it('水道舊名冊：先玩甲並存檔、重新載入後才選乙，乙仍看得到自己的提示，看過就不重複', () => {
  const sluiceEntrance = { mapId: 'sluice', ...landing('dock', 'sluice') }
  const oldSluiceHero = (name: string): SaveData => {
    const { sluiceLayoutVersion: _, ...base } = oldSave({ dungeonLayoutVersion, mineLayoutVersion, templeLayoutVersion })
    return { ...base, character: { ...base.character, name }, player: { mapId: 'sluice', x: 0, y: 0 } }
  }
  const [first, second] = [oldSluiceHero('甲'), oldSluiceHero('乙')].map(({ storage: _, ...save }) => save)
  const roster = JSON.stringify({
    format: 'ember-realm-roster', version: 1, revision: 3, selected: 'hero-1',
    characters: [{ id: 'hero-1', save: first }, { id: 'hero-2', save: second }], storage: [],
  })
  const storage = memoryStorage({ [rosterStorageKey]: roster })
  const open = () => createSaveStore(storage, classes, huntGear)
  const playSluice = (store: SaveStore, name: string) => {
    const save = store.choose(store.roster().findIndex(hero => hero.character.name === name))!
    const game = loadSaved(save)
    const notices = game.drainEvents().filter(event => event.type === 'dungeon-layout-moved').length
    expect(game.snapshot()).toMatchObject({ mapId: 'sluice', player: landing('dock', 'sluice') })
    store.write(game.save(new Date(0))!)
    return notices
  }
  expect(playSluice(open(), '甲')).toBe(1)
  expect(playSluice(open(), '乙')).toBe(1)
  expect(playSluice(open(), '甲')).toBe(0)
  expect(playSluice(open(), '乙')).toBe(0)
  expect(open().roster().map(save => save.player)).toEqual([sluiceEntrance, sluiceEntrance])
})

it('回燈塔舊名冊：先玩甲並存檔、重新載入後才選乙，乙仍看得到自己的提示，看過就不重複', () => {
  const towerEntrance = { mapId: 'tower', ...landing('sluice', 'tower') }
  const oldTowerHero = (name: string): SaveData => {
    const { towerLayoutVersion: _, ...base } = oldSave({ dungeonLayoutVersion, mineLayoutVersion, templeLayoutVersion, sluiceLayoutVersion })
    return { ...base, character: { ...base.character, name }, player: { mapId: 'tower', x: 0, y: 0 } }
  }
  const [first, second] = [oldTowerHero('甲'), oldTowerHero('乙')].map(({ storage: _, ...save }) => save)
  const roster = JSON.stringify({
    format: 'ember-realm-roster', version: 1, revision: 3, selected: 'hero-1',
    characters: [{ id: 'hero-1', save: first }, { id: 'hero-2', save: second }], storage: [],
  })
  const storage = memoryStorage({ [rosterStorageKey]: roster })
  const open = () => createSaveStore(storage, classes, huntGear)
  const playTower = (store: SaveStore, name: string) => {
    const save = store.choose(store.roster().findIndex(hero => hero.character.name === name))!
    const game = loadSaved(save)
    const notices = game.drainEvents().filter(event => event.type === 'dungeon-layout-moved').length
    expect(game.snapshot()).toMatchObject({ mapId: 'tower', player: landing('sluice', 'tower') })
    store.write(game.save(new Date(0))!)
    return notices
  }
  expect(playTower(open(), '甲')).toBe(1)
  expect(playTower(open(), '乙')).toBe(1)
  expect(playTower(open(), '甲')).toBe(0)
  expect(playTower(open(), '乙')).toBe(0)
  expect(open().roster().map(save => save.player)).toEqual([towerEntrance, towerEntrance])
})
