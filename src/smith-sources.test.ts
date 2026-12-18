import { expect, it } from 'vitest'
import { inventory } from './book-items'
import { recipes } from './data/smith'
import { huntWorld, huntKinds } from './data/hunts'
import { materialSources } from './smith-sources'

it('灰燼甲殼優先列出入口附近的甲蟲，每區每種只列一次', () => {
  const sources = materialSources('ash-shell')
  expect(sources[0]).toMatchObject({ mapId:'field', mapName:'野外', kind:'ash-beetle', chance:1 })
  expect(new Set(sources.map(s => s.mapId + '/' + s.kind)).size).toBe(sources.length)
  expect(materialSources('brand-sword')).toEqual([])
})

it('圖鑑列出材料可製成的裝備及每件配方和工錢', () => {
  const book = inventory()
  const lines = (id:string) => Object.fromEntries(book.find(entry => entry.id === id)!.lines)
  expect(lines('ash-shell').製作用途).toContain('蛾翼短刃')
  expect(lines('veil-fang').製作).toContain('灰燼甲殼 ×3')
  expect(lines('veil-fang').製作).toContain('20 金幣')
  expect(lines('veil-fang').工坊).toContain('鍛刃師')
})

it('材料都有實際在地重生點，沒有同區同種重複或零掉率', () => {
  const ids = new Set(recipes.flatMap(r => r.materials.map(m => m.itemId)))
  for (const id of ids) {
    const sources = materialSources(id)
    expect(sources.length).toBeGreaterThan(0)
    expect(new Set(sources.map(s => s.mapId + '/' + s.kind)).size).toBe(sources.length)
    for (const {mapId,x,y,kind,chance} of sources) {
      const map = huntWorld.maps[mapId]
      expect([...map.monsterSpawns,...map.bossSpawns]).toContainEqual(expect.objectContaining({kind,at:{x,y}}))
      expect(huntKinds[kind].loot?.entries.some(e => e.itemId === id)).toBe(true)
      expect(chance).toBeGreaterThan(0)
      expect(chance).toBeLessThanOrEqual(1)
    }
  }
})

it('燼紋圖鑑標示製作專屬，不誤列購買、初始、掉落或任務取得', () => {
  const entries = inventory().filter(e => e.id.startsWith('brand-'))
  expect(entries).toHaveLength(9)
  for (const entry of entries) {
    const lines = Object.fromEntries(entry.lines)
    expect(lines.製作).toContain('製作專屬')
    for (const label of ['掉落','出沒','初始','購買','獎勵']) expect(lines[label]).toBeUndefined()
  }
})
