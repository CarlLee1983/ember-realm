import { advice } from './region-advice'
import { allies, monsterIllustration, monsters, residents, transformations, type Entry } from '../bestiary-data'
import { abilities, professions } from '../book-abilities'
import { inventory } from '../book-items'
import { settlementsOf, zoneAt } from '../core/zones'
import { classes } from '../data/classes'
import { forms, formRules, formStyles } from '../data/forms'
import { huntKinds, hunts, huntWorld } from '../data/hunts'
import { items } from '../data/items'
import { quests } from '../data/quests'
import { skills } from '../data/skills'
import { recipes } from '../data/smith'
import { detailedImage } from '../render/icon-detail'
import { rarityLabels } from '../render/item-labels'
import { deathGradeLabels } from '../render/overlay/labels'
import { mapArt, mapIllustration } from './map-illustration'
import type { Category, RecordCard } from './types'

function card(category: Category, entry: Entry, art = category + '/' + entry.id): RecordCard {
  const illustration = '/illustrations/' + art + '.png'
  const detail = '/detail/' + art + '.png'
  // 地圖的大圖在 illustrations，與道具和角色相反。
  const image = category === 'zones' ? detail : illustration
  const detailImage = category === 'zones' ? illustration
    : category === 'classes' ? detail : detailedImage(illustration)
  return { ...entry, category, image, detailImage, links: [] }
}

const quarry = hunts.map(({ kind, formId, mapId, at, scrollId }) => {
  const m = huntKinds[kind]
  const zone = zoneAt(huntWorld, mapId, at)!
  const scroll = items[scrollId]
  const entry = card('monsters', {
    id: kind, name: m.name, group: '卷軸獵物', zone: zone.name,
    subtitle: zone.name + ' · ' + (zone.deep.includes(kind) ? '深處' : '淺處') + ' · 被動',
    drops: [{ id: scrollId, name: scroll.name, rarity: scroll.rarity }],
    lines: [
      ['獵場', huntWorld.maps[mapId].name + ' (' + at.x + ', ' + at.y + ')'],
      ['體質', 'HP ' + m.maxHp + '　攻 ' + m.attack + '　防 ' + m.defense + '　魔抗 ' + m.magicResist],
      ['普攻', (m.range ?? 1) + ' 格　每 ' + m.attackIntervalMs / 1000 + ' 秒出手'],
      ['必掉', scroll.name + ' × 1'],
    ],
  }, 'forms/' + formId)
  const style = formStyles[formId]
  if (style) entry.lines.push(['造型', style])
  return entry
})

const npcs = residents().map(e => card('npcs', e))
const settlements = settlementsOf(huntWorld)

export const catalog: Record<Category, RecordCard[]> = {
  items: inventory().map(e => {
    const item = items[e.id]
    return { ...card('items', e), rarity: item && rarityLabels[item.rarity], level: item?.minLevel }
  }),
  monsters: [...monsters().map(e => card('monsters', e, monsterIllustration(e.id))), ...quarry],
  classes: professions().map(e => card('classes', e)),
  skills: abilities().map(e => card('skills', e)),
  forms: transformations().map(e => {
    const tier = forms[e.id].tier
    return { ...card('forms', e), level: tier ? formRules.tierMinLevels[tier - 1] : undefined }
  }),
  companions: allies().map(e => card('companions', e)),
  npcs,
  zones: huntWorld.zones.map(z => {
    const group = settlements.find(s => s.id === z.settlement)!.name
    const level = z.levels.from
    const maps = z.maps.length > 1
      ? { maps: z.maps.map(({ mapId }) => ({ name: huntWorld.maps[mapId]!.name, image: mapIllustration(mapId) })) }
      : {}
    return { level, ...maps, ...card('zones', {
      id: z.id, name: z.name, group, subtitle: group + ' · Lv.' + level + '–' + z.levels.to,
      lines: [
        ['地圖', z.maps.map(({ mapId }) => huntWorld.maps[mapId].name).join('、')],
        ['探路', advice[z.id]],
        ['死亡分級', deathGradeLabels[z.deathGrade]],
        ['首領', huntKinds[z.boss].name],
      ],
    }, mapArt(z.maps.at(-1)!.mapId)) }
  }),
  quests: quests.map(q => {
    const npc = npcs.find(n => n.id === q.npc)!
    const group = classes[q.classId].name
    const o = q.objective
    const goal = o.kind === 'kill' ? '擊殺' + huntKinds[o.monster].name : '收集' + items[o.itemId].name
    return { level: q.level, ...card('quests', {
      id: q.id, name: q.name, group, zone: npc.zone, subtitle: group + ' · ' + q.level + ' 級',
      lines: [
        ['委託', q.text], ['接取與回報', npc.zone + ' · ' + npc.name],
        ['目標', goal + ' × ' + o.quantity],
        ['獎勵', q.rewards.map(r => items[r.itemId].name + ' × ' + (r.quantity ?? 1)).join('、')],
      ],
    }, 'items/' + q.rewards[0].itemId) }
  }),
}

function find(category: Category, id: string): RecordCard {
  const entry = catalog[category].find(e => e.id === id)
  if (!entry) throw new Error('圖鑑找不到 ' + category + '/' + id)
  return entry
}

function link(from: RecordCard, label: string, to: RecordCard) {
  const ref = { category: to.category, id: to.id }
  const group = from.links.find(g => g.label === label)
  if (!group) from.links.push({ label, entries: [ref] })
  else if (!group.entries.some(e => e.category === ref.category && e.id === ref.id)) group.entries.push(ref)
}

function connect(a: RecordCard, label: string, b: RecordCard, reverse: string) {
  link(a, label, b)
  link(b, reverse, a)
}

for (const z of huntWorld.zones) {
  const zone = find('zones', z.id)
  for (const id of z.shallow) connect(zone, '淺處', find('monsters', id), '出沒地區')
  for (const id of z.deep) connect(zone, '深處', find('monsters', id), '出沒地區')
  for (const id of z.tame) connect(zone, '溫馴生物', find('monsters', id), '出沒地區')
  connect(zone, '首領', find('monsters', z.boss), '出沒地區')
}

for (const m of catalog.monsters) {
  for (const drop of m.drops ?? []) connect(m, '掉落道具', find('items', drop.id), '掉落來源')
}

for (const h of hunts) {
  connect(find('monsters', h.kind), '對應形態', find('forms', h.formId), '卷軸獵物')
}

for (const recipe of recipes) {
  const product = find('items', recipe.itemId)
  for (const material of recipe.materials) connect(product, '打造材料', find('items', material.itemId), '可打造')
}

for (const profession of catalog.classes) {
  for (const { skillId, minLevel } of classes[profession.id].skills) {
    const skill = find('skills', skillId)
    skill.level = Math.min(skill.level ?? minLevel, minLevel)
    connect(profession, '職業技能', skill, '習得職業')
  }
}

for (const skill of catalog.skills) {
  const effect = skills[skill.id].effect
  if (effect.kind === 'enter-form') connect(skill, '覺醒形態', find('forms', effect.formId), '覺醒技能')
  if (effect.kind === 'summon') connect(skill, '召喚物', find('companions', effect.companionKind), '召喚技能')
}

for (const item of catalog.items) {
  const use = items[item.id]?.use
  if (use?.kind === 'learn-skill') connect(item, '習得技能', find('skills', use.skillId), '技能書')
}

for (const q of quests) {
  const quest = find('quests', q.id)
  connect(quest, '限定職業', find('classes', q.classId), '職業任務')
  connect(quest, '委託人', find('npcs', q.npc), '委託任務')
  const o = q.objective
  const target = o.kind === 'kill' ? find('monsters', o.monster) : find('items', o.itemId)
  connect(quest, '任務目標', target, '相關任務')
  for (const reward of q.rewards) connect(quest, '任務獎勵', find('items', reward.itemId), '獎勵來源')
}
