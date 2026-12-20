import { expect, it } from 'vitest'
import { classes } from '../data/classes'
import { companionKinds } from '../data/companions'
import { forms, formStyles } from '../data/forms'
import { huntKinds, hunts, huntWorld } from '../data/hunts'
import { items } from '../data/items'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { recipes } from '../data/smith'
import { trainingZones } from '../data/zones'
import { filterBook } from './book-filter'
import { catalog } from './catalog'
import type { Category, RecordCard } from './types'

it('官網收錄正式資料每個條目一次，包含貨幣與卷軸獵物', () => {
  expect(catalog.items.filter(i => i.group === '貨幣').map(i => i.id)).toEqual(['gold'])
  expect(catalog.items.filter(i => i.group !== '貨幣')).toHaveLength(Object.keys(items).length)
  const expected: Record<Category, string[]> = {
    items: ['gold', ...Object.keys(items)],
    monsters: Object.keys(huntKinds),
    classes: Object.keys(classes),
    skills: Object.keys(skills),
    forms: Object.keys(forms),
    companions: Object.keys(companionKinds),
    npcs: Object.values(huntWorld.maps).flatMap(m => m.npcs.map(n => n.id)),
    quests: quests.map(q => q.id),
    zones: trainingZones.map(z => z.id),
  }
  for (const category of Object.keys(expected) as Category[]) {
    expect(catalog[category].map(card => card.id).sort(), category).toEqual(expected[category].sort())
  }
})

it('所有圖鑑插圖與大圖都在原有素材中', () => {
  const paths = import.meta.glob('/public/{illustrations,detail,motion}/**/*.png')
  for (const card of Object.values(catalog).flat()) {
    const folder = card.category === 'zones' ? 'illustrations'
      : ['monsters', 'forms', 'companions', 'npcs'].includes(card.category) ? 'motion' : 'detail'
    expect(card.detailImage, card.id).toMatch('/' + folder + '/')
  }
  const images = Object.values(catalog).flat().flatMap(c => [c.image, c.detailImage])
  expect(images.filter(image => image && !('/public' + image in paths))).toEqual([])
})

function linksTo(card: RecordCard, category: Category, id: string) {
  return card.links.some(group => group.entries.some(e => e.category === category && e.id === id))
}

it('每隻怪物可往返出沒地區與掉落道具，卷軸獵物另有對應形態', () => {
  for (const monster of catalog.monsters) {
    const zone = catalog.zones.find(z => z.name === monster.zone)!
    expect(linksTo(monster, 'zones', zone.id), monster.id).toBe(true)
    expect(linksTo(zone, 'monsters', monster.id), monster.id).toBe(true)
    for (const { itemId } of huntKinds[monster.id].loot?.entries ?? []) {
      const item = catalog.items.find(i => i.id === itemId)!
      expect(linksTo(monster, 'items', item.id), monster.id).toBe(true)
      expect(linksTo(item, 'monsters', monster.id), item.id).toBe(true)
    }
  }
  for (const hunt of hunts) {
    const monster = catalog.monsters.find(m => m.id === hunt.kind)!
    const form = catalog.forms.find(f => f.id === hunt.formId)!
    expect(linksTo(monster, 'forms', form.id)).toBe(true)
    expect(linksTo(form, 'monsters', monster.id)).toBe(true)
    expect(monster.lines).toContainEqual(['必掉', items[hunt.scrollId].name + ' × 1'])
  }
})

it('職業可查技能、任務、獎勵，打造品可查材料，所有連結都有回程', () => {
  for (const profession of catalog.classes) {
    for (const skill of classes[profession.id].skills) {
      expect(linksTo(profession, 'skills', skill.skillId)).toBe(true)
    }
  }
  for (const q of quests) {
    const quest = catalog.quests.find(entry => entry.id === q.id)!
    expect(linksTo(quest, 'classes', q.classId)).toBe(true)
    expect(linksTo(quest, 'npcs', q.npc)).toBe(true)
    for (const reward of q.rewards) expect(linksTo(quest, 'items', reward.itemId)).toBe(true)
  }
  for (const recipe of recipes) {
    const product = catalog.items.find(i => i.id === recipe.itemId)!
    for (const material of recipe.materials) expect(linksTo(product, 'items', material.itemId)).toBe(true)
  }
  for (const entry of Object.values(catalog).flat()) {
    for (const ref of entry.links.flatMap(g => g.entries)) {
      const target = catalog[ref.category].find(e => e.id === ref.id)!
      expect(linksTo(target, entry.category, entry.id), entry.id + ' → ' + ref.id).toBe(true)
    }
  }
})

it('搜尋外觀名稱同時找到變身與卷軸獵物', () => {
  const records = [...catalog.forms, ...catalog.monsters]
  for (const [formId, style] of Object.entries(formStyles)) {
    const hunt = hunts.find(h => h.formId === formId)!
    const matches = filterBook(records, { q: style })
    expect(matches.map(m => m.id), style).toEqual(expect.arrayContaining([formId, hunt.kind]))
  }
})
