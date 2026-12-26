import { describe, expect, it } from 'vitest'
import { serializeSave, type SaveData } from '../core/save'
import { huntGear, loadSaved, oldSave } from '../core/test-old-saves'
import { landing } from '../core/test-places'
import { toWorld } from '../core/overland'
import { mapOf } from '../core/world'
import { huntWorld } from '../data/hunts'
import { classes } from '../data/classes'
import { createSaveStore, rosterStorageKey, saveStorageKey, type SaveStore } from './save-store'

const layouts = [
  { title: '地城格局', notice: 'dungeon-layout-moved', mapId: 'dungeon', entrance: landing('field', 'dungeon') },
  { title: '熄火礦坑格局', notice: 'dungeon-layout-moved', mapId: 'mine', entrance: mapOf(huntWorld, 'mine').entrance! },
  { title: '熄燈聖殿格局', notice: 'dungeon-layout-moved', mapId: 'temple', entrance: mapOf(huntWorld, 'temple').entrance! },
  { title: '逆潮水道格局', notice: 'dungeon-layout-moved', mapId: 'sluice', entrance: mapOf(huntWorld, 'sluice').entrance! },
  { title: '回燈塔格局', notice: 'dungeon-layout-moved', mapId: 'tower', entrance: mapOf(huntWorld, 'tower').entrance! },
  { title: '大陸地形', notice: 'continent-layout-moved', mapId: 'field', entrance: mapOf(huntWorld, 'field').entrance! },
] as const

function memoryStorage(entries: Record<string, string> = {}) {
  const items = new Map(Object.entries(entries))
  return { items, getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) }
}

describe.each(layouts)('$title 改版的名冊提示', ({ notice, mapId, entrance }) => {
  /** 改版前留在重畫圖上的角色。 */
  function oldHero(name: string): SaveData {
    const base = oldSave()
    return { ...base, character: { ...base.character, name }, player: { mapId, x: 0, y: 0 } }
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
    const notices = game.drainEvents().filter(event => event.type === notice).length
    expect(game.snapshot()).toMatchObject({ mapId, player: toWorld(huntGear.world, mapId, entrance) })
    store.write(game.save(new Date(0))!)
    return notices
  }

  function eachSeesOwnNoticeOnce(storage: ReturnType<typeof memoryStorage>) {
    const open = () => createSaveStore(storage, classes, huntGear)
    expect(play(open(), '甲')).toBe(1)
    expect(play(open(), '乙')).toBe(1)
    expect(play(open(), '甲')).toBe(0)
    expect(play(open(), '乙')).toBe(0)
    expect(open().roster().map(save => save.player)).toEqual([{ mapId, ...entrance }, { mapId, ...entrance }])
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
})
