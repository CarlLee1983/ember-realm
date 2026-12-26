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
import { mapIllustration } from './map-illustration'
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

it('鹽風灘地區詳情指引官道進港、碼頭搭船與首領方向', () => {
  const coast = catalog.zones.find(zone => zone.id === 'shoal')!
  expect(coast.lines).toContainEqual(['探路', expect.stringMatching(/餘燼渡.*官道.*引燈港.*船夫.*東北.*寄殼王/)])
})

// 票 29：手寫攻略不寫戶外座標，只寫方位與地標；獨立場景的座標照舊。
it('戶外練功區的探路不寫座標，礦坑的座標與獵物所在格一致', () => {
  const route = (id: string) => catalog.zones.find(zone => zone.id === id)!.lines.find(([label]) => label === '探路')![1]
  for (const zone of trainingZones) {
    if (zone.maps.every(({ mapId }) => huntWorld.outdoors![mapId])) expect(route(zone.id), zone.id).not.toMatch(/[（(]\d/)
  }
  const archer = catalog.monsters.find(card => card.id === 'hunt-bone-archer')!
  expect(archer.lines).toContainEqual(['獵場', '熄火礦坑 (89, 89)'])
  expect(route('dead-mine')).toContain('下樓口要走近才標示')
})

it('三位守衛指的是大陸上的走法', () => {
  const guidance = (id: string) => catalog.npcs.find(npc => npc.id === id)!.lines.find(([label]) => label === '指引')![1]
  expect(guidance('guard')).toMatch(/南門.*官道.*餘燼渡.*東門.*風鳴高地.*灰沼.*灰冠堡/)
  expect(guidance('ferry-guard')).toMatch(/官道.*爐火鎮.*灰冠堡.*引燈港.*東側碼頭.*船夫/)
  expect(guidance('keep-guard')).toMatch(/西門.*官道.*餘燼渡.*北門.*灰沼.*南門.*焦風峽谷.*熄燈聖殿/)
  expect(guidance('keep-guard')).not.toContain('北門通回')
})

it('兩位船夫查得到所在據點、目的地與票價', () => {
  const boatmen = catalog.npcs.filter(npc => npc.group === '航線')
  expect(boatmen.map(npc => [npc.name, npc.zone, npc.lines.find(([label]) => label === '服務')![1]])).toEqual([
    ['渡口船夫', '餘燼渡', '搭船往引燈港，票價 300 金幣'],
    ['引燈港船夫', '引燈港', '搭船往餘燼渡，票價 300 金幣'],
  ])
})

it('多張圖的練功區逐張列出名稱與插圖，單張圖的不另列', () => {
  const waste = catalog.zones.find(zone => zone.id === 'rust-waste')!
  expect(waste.maps).toEqual([
    { name: '鏽蝕荒原西岸', image: '/illustrations/maps/wastes-west.png' },
    { name: '鏽蝕荒原', image: '/illustrations/maps/wastes.png' },
  ])
  expect(catalog.zones.find(zone => zone.id === 'shoal')!.maps).toBeUndefined()
  // 廢爐鍛坊沒有自己的插圖，沿用地城的圖，靠名稱分辨。
  expect(catalog.zones.find(zone => zone.id === 'dungeon')!.maps!.slice(0, 2)).toEqual([
    { name: '地城', image: '/illustrations/maps/dungeon.png' },
    { name: '廢爐鍛坊', image: '/illustrations/maps/dungeon.png' },
  ])
})

it('每個練功區的每張地圖都有插圖檔', () => {
  const files = import.meta.glob('/public/illustrations/maps/*.png')
  const missing = trainingZones.flatMap(zone => zone.maps).map(({ mapId }) => '/public' + mapIllustration(mapId)).filter(path => !(path in files))
  expect(missing).toEqual([])
  expect(mapIllustration('wastes-west')).toBe('/illustrations/maps/wastes-west.png')
})

it('查鹽玻璃能找到委託人、需求量與掉落怪物', () => {
  const glass = catalog.items.find(entry => entry.id === 'salt-glass')!
  expect(glass.lines).toContainEqual(['接取與回報', '引燈港 · 老引燈人（50 級，需 6 件）'])
  expect(glass.lines).toContainEqual(['掉落', expect.stringContaining('背鹽螺')])
})

it('重置道具可查最高等級對應的商店原價', () => {
  const reset = catalog.items.find(entry => entry.id === 'attribute-reset')!
  expect(reset.lines).toContainEqual(['原價（依最高等級）', expect.stringContaining('50 級起 1620000 金幣')])
})

it('海岸沿途標出兩處危險區，回燈塔分清望海臺與首領方向', () => {
  const coast = catalog.zones.filter(zone => zone.group === '引燈港')
  expect(coast.map(zone => zone.name)).toEqual(['鹽風灘', '折桅船塢', '逆潮水道', '回燈塔'])
  expect(coast.filter(zone => zone.lines.some(([key, value]) => key === '死亡分級' && value === '危險區')).map(zone => zone.id)).toEqual(['sluice', 'tower'])
  expect(coast.at(-1)!.lines).toContainEqual(['探路', expect.stringMatching(/船形.*望海臺.*斷刃.*守夜人/)])
})

it('舊燈鏡連到四種塔內獵物與六職徽戒，41 級的回報地點仍是灰冠堡', () => {
  const lens = catalog.items.find(entry => entry.id === 'old-lens')!
  expect(lens.lines).toContainEqual(['接取與回報', '引燈港 · 老引燈人（65 級，需 8 件）'])
  const sources = catalog.monsters.filter(entry => linksTo(lens, 'monsters', entry.id))
  expect(sources.map(entry => entry.id).sort()).toEqual(['backlit-guard','beacon-hound','flameless-keeper','mirror-moth'])
  for (const role of catalog.classes) {
    const job = catalog.quests.find(entry => entry.id === role.id + '-old-lens')!
    expect(linksTo(lens, 'quests', job.id)).toBe(true)
    expect(linksTo(job, 'items', role.id + '-beacon-ring')).toBe(true)
    const old = catalog.quests.find(entry => entry.id === role.id + '-temple-wick')!
    expect(old.lines).toContainEqual(['接取與回報', '灰冠堡 · 堡衛長'])
  }
})

it('地城的骷髏只借用形態插圖，保留一般怪的掉落與連結', () => {
  const dungeon = filterBook(catalog.monsters, { q: '地城', zone: '地城' })
  for (const [id, form] of [['rust-skeleton', 'bone-swordsman'], ['shield-skeleton', 'bone-guard'], ['bow-skeleton', 'bone-archer']]) {
    const entry = dungeon.find(e => e.id === id)!
    expect(entry.image).toBe('/illustrations/forms/' + form + '.png')
    expect(entry.detailImage).toBe('/motion/forms/' + form + '.png')
    expect(entry.group).not.toBe('卷軸獵物')
    expect(linksTo(entry, 'forms', form)).toBe(false)
    expect(entry.drops?.some(drop => drop.name.includes('變身卷軸'))).toBe(false)
  }
  expect(filterBook(catalog.monsters, { q: '往後段的大廳' }).map(m => m.id)).toEqual(['kiln-ogre'])
})

it('探路和食人魔圖卡都標明墓廊入口，避免在地城 1F 找食人魔', () => {
  const zone = catalog.zones.find(z => z.id === 'dungeon')!
  // 手寫攻略只寫樓層，往沉鐘墓廊要經過廢爐鍛坊。
  expect(zone.lines).toContainEqual(['探路', expect.stringMatching(/地城的三種骷髏.*廢爐鍛坊.*褐鬃蠻妖.*廢爐鍛坊，再下到沉鐘墓廊.*後段.*爐腹食人魔/)])
  expect(filterBook(catalog.monsters, { q: '下到廢爐鍛坊' }).map(m => m.id)).toContain('kiln-ogre')
})

it('地城四層的怪物、卷軸獵物與首領都查得到所在樓層', () => {
  const floors = ['dungeon', 'foundry', 'crypt', 'vault']
  expect(catalog.zones.find(zone => zone.id === 'dungeon')!.lines).toContainEqual(['地圖', '地城、廢爐鍛坊、沉鐘墓廊、封印地庫'])
  for (const mapId of floors) {
    const map = huntWorld.maps[mapId]!
    for (const { kind } of [...map.monsterSpawns, ...map.bossSpawns]) {
      const hunting = catalog.monsters.find(card => card.id === kind)!.lines.filter(([label]) => label === '獵場')
      expect(hunting.map(([, text]) => text), kind).toContainEqual(expect.stringContaining(map.name))
    }
  }
})
