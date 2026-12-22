import { skeletonForms } from './data/art'
import { entryChance } from './core/loot'
import { huntingSpecialties } from './data/hunting-specialties'
import { monsterKinds } from './data/monsters'
import { hunts, huntWorld } from './data/hunts'
import { trainingZones } from './data/zones'
import { items } from './data/items'
import { statusLabels } from './render/overlay/labels'
import { classes } from './data/classes'
import { forms, formRules, formStyles } from './data/forms'
import { companionKinds } from './data/companions'
import { hireEntries } from './data/mercenaries'
import { skills } from './data/skills'
import { describeForm } from './render/form-text'
import { quests } from './data/quests'

export interface Entry {
  id: string
  name: string
  group: string
  zone?: string
  hunt?: {kind:string; name:string}
  folder?: string
  pair?: {folder:string; id?:string; titles:[string,string]}
  drops?: {id:string; name:string; rarity:string}[]
  subtitle: string
  lines: [string, string][]
}

export function searchEntries(entries: readonly Entry[], query: string, group = '', zone = ''): Entry[] {
  const keyword = query.trim().toLowerCase().replace(/([武防])券/g, '$1卷')
  const matches = (text: string) => text.toLowerCase().includes(keyword)
  const featured: Entry[] = []
  const others: Entry[] = []
  for (const e of entries) {
    if ((group && e.group !== group) || (zone && e.zone !== zone)) continue
    if (keyword && e.lines.some(([label, text]) => label === '特產' && matches(text))) featured.push(e)
    else if (!keyword || [e.name, e.group, e.subtitle, ...e.lines.flat()].some(matches) ||
      e.drops?.some(d => matches(d.name))) others.push(e)
  }
  return [...featured, ...others]
}

const dropRate = new Intl.NumberFormat('zh-TW', { style: 'percent', maximumFractionDigits: 2 })

export function monsterIllustration(id: string) {
  const form = skeletonForms.get(id)
  return form ? 'forms/' + form : 'monsters/' + id
}

const stairs = huntWorld.maps.dungeon.portals.find(p => p.to === 'crypt')!.at
export const cryptRoute = `從地城東廳 (${stairs.x}, ${stairs.y}) 下到沉鐘墓廊`

export function monsters(): Entry[] {
  return Object.entries(monsterKinds).map(([id,m]) => {
    const zone = trainingZones.find(z => z.boss === id || [...z.shallow,...z.deep,...z.tame].includes(id))
    const traits = m.boss ?? m
    const group = m.boss ? '首領' : m.tame ? '溫馴' : m.behaviour === 'aggressive' ? '主動' : '被動'
    const area = zone?.deep.includes(id) ? '深處' : zone?.shallow.includes(id) ? '淺處' : group
    const lines: Entry['lines'] = [
      ['體質', 'HP ' + m.maxHp + '　攻 ' + m.attack + '　防 ' + m.defense + '　魔抗 ' + m.magicResist],
      ['普攻', (m.range ?? 1) + ' 格　每 ' + m.attackIntervalMs / 1000 + ' 秒出手'],
    ]
    if (zone && zone.maps.length > 1 && zone.maps.every(entry => !entry.rect)) {
      for (const { mapId } of zone.maps) {
        const map = huntWorld.maps[mapId]
        const spawns = (m.boss ? map.bossSpawns : map.monsterSpawns).filter(s => s.kind === id)
        if (!spawns.length) continue
        const room = mapId === 'dungeon' && skeletonForms.has(id) ? '北廳'
          : mapId === 'dungeon' && id === 'brown-mane-brute' ? '南段'
          : mapId === 'crypt' && id === 'kiln-ogre' ? '東翼' : ''
        const { x, y } = spawns[0].at
        lines.push(['獵場', map.name + room + ' ' + spawns.length + ' 隻，從 (' + x + ', ' + y + ') 找起'])
      }
    }
    if (id === 'kiln-ogre') lines.push(['路線', cryptRoute + '，往東翼的兩座大廳走。'])
    if (m.boss) lines.push(['重生','擊敗後 ' + m.boss.respawnMs / 60000 + ' 分鐘'])
    for (const {skill} of m.spells ?? []) {
      lines.push([skill.name, [skill.description,skill.range && '射程 ' + skill.range + ' 格',skill.castMs && '前搖 ' + skill.castMs / 1000 + ' 秒'].filter(Boolean).join(' · ')])
    }
    if (m.tame) lines.push(['留意','需手動點選，範圍技能不會波及。擊殺聲望 ' + m.reputation + '，休閒模式也會扣除。'])
    else lines.push(['應對',[
      m.behaviour === 'aggressive' ? '視野 ' + m.sightRange + ' 格，會主動追擊' : '未受攻擊前保持被動',
      traits.seesThroughStealth ? '能看穿隱身' : '',
      m.spells?.some(s => s.skill.castMs) ? '看見前搖時離開攻擊範圍' : (m.range ?? 1) > 1 ? '利用障礙阻斷射線' : '拉開距離避開普攻',
    ].filter(Boolean).join('。')])
    if (traits.statusImmune?.length) lines.push(['免疫',traits.statusImmune.map(key => statusLabels[key]).join('、')])
    const resist = Object.entries(m.statusResist ?? {}).filter(([,v]) => v > 0)
    if (resist.length) lines.push(['抗性',resist.map(([k,v]) => statusLabels[k as keyof typeof statusLabels] + ' +' + v).join('、')])
    const weak = Object.entries(m.statusResist ?? {}).filter(([,v]) => v < 0)
    if (weak.length) lines.push(['弱點',weak.map(([k,v]) => statusLabels[k as keyof typeof statusLabels] + '抗性 ' + v).join('、')])
    const gold = m.loot?.gold
    const loot = m.loot?.entries ?? []
    const specialties = huntingSpecialties[id] ?? []
    const featured = specialties.flatMap(itemId => loot.filter(entry => entry.itemId === itemId))
    if (featured.length) {
      const use = items[featured[0].itemId].use
      const alias = use?.kind === 'enhance' ? (use.enhanceClass === 'armor' ? '防卷 · ' : '武卷 · ') : ''
      const rewards = featured.map(entry => items[entry.itemId].name + ' ' + dropRate.format(entryChance(items, entry)))
      lines.push(['特產', alias + '1 倍掉率　' + rewards.join('、')])
    }
    const drops = [...featured, ...loot.filter(entry => !specialties.includes(entry.itemId))]
      .map(({itemId}) => ({id:itemId,name:items[itemId].name,rarity:items[itemId].rarity}))
    if (gold) lines.push(['金幣',gold.min + '–' + gold.max])
    if (!drops?.length && !gold) lines.push(['掉落','無'])
    return {id,name:m.name,drops,group,zone:zone?.name,subtitle:zone ? zone.name + ' · ' + area + '　Lv.' + zone.levels.from + '–' + zone.levels.to : group,lines}
  })
}

export function access(id: string) {
  return Object.values(classes).flatMap(c => c.skills.filter(s => s.skillId === id)
    .map(s => c.name + ' ' + s.minLevel + ' 級')).join('、')
}

export function transformations(): Entry[] {
  return Object.entries(forms).map(([id,form]) => {
    const info = describeForm(form)
    const hunt = hunts.find(h => h.formId === id)
    const lines: Entry['lines'] = []
    if (id === 'knell-knight') lines.push(['造型',formStyles[id] + ' · 斜切重甲與深紅披風，熔火沿著劍刃亮起。'])
    if (id === 'aurora-archer') lines.push(['造型',formStyles[id] + ' · 銀羽甲與深藍披風，弓臂泛著冰藍光。'])
    if (form.tier) lines.push(['門檻',formRules.tierMinLevels[form.tier - 1] + ' 級，使用第 ' + form.tier + ' 階以上變身卷軸'])
    else for (const [key,s] of Object.entries(skills)) {
      if (s.effect.kind === 'enter-form' && s.effect.formId === id)
        lines.push(['覺醒',access(key) + ' · ' + s.name + ' · ' + s.effect.durationMs / 1000 + ' 秒'])
    }
    if (hunt) {
      lines.push(['狩獵',hunt.name + ' · ' + huntWorld.maps[hunt.mapId].name + ' (' + hunt.at.x + ', ' + hunt.at.y + ')'],
        ['必掉',items[hunt.scrollId].name + ' × 1'])
    }
    const speed = form.modifiers.attackSpeed === undefined ? ' · 攻速不變' : ''
    lines.push(['修正',info.modifiers + speed],['裝備',info.weapons],['技能',info.rule])
    const family = form.family ?? (form.weaponClasses.includes('ranged') ? '機動' : '強攻')
    const group = form.legendary ? '傳奇' : info.tier
    return {id,name:form.name,hunt,group,subtitle:form.tier ? group + ' · ' + family : '職業覺醒',lines}
  })
}

export function allies(): Entry[] {
  return Object.entries(companionKinds).map(([id,c]) => {
    const hire = Object.values(hireEntries).find(h => h.kind === id)
    const group = hire ? '傭兵' : '召喚物'
    const lines: Entry['lines'] = []
    if (hire) {
      const town = Object.values(huntWorld.maps).find(map => map.npcs.some(n => n.role === 'recruiter' && n.offers.some(key => hireEntries[key] === hire)))
      if (town?.settlement) lines.push(['據點',town.settlement.name + ' · 招募官'])
      lines.push(['招募',hire.minLevel + ' 級 · 基價 ' + hire.price + ' 金幣 · ' + hire.durationMs / 60000 + ' 分鐘'])
    } else for (const [key,s] of Object.entries(skills)) {
      if (s.effect.kind === 'summon' && s.effect.companionKind === id)
        lines.push(['召喚',access(key) + ' · ' + s.name + ' × ' + s.effect.count + ' · ' + s.effect.durationMs / 1000 + ' 秒'])
    }
    lines.push(['基礎','HP ' + c.maxHp + '　攻 ' + c.attack + '　防 ' + c.defense],
      ['普攻',(c.range ?? 1) + ' 格　每 ' + c.attackIntervalMs / 1000 + ' 秒出手'],
      ['名額','每隻佔 ' + c.slots + ' 格，主人死亡時' + (c.onOwnerDeath === 'keep' ? '保留' : '解散')])
    return {id,name:c.name,group,subtitle:group + ' · ' + ((c.range ?? 1) > 1 ? '遠程' : '近戰'),lines}
  })
}

export function residents(): Entry[] {
  const services = {
    merchant:'買賣', storekeeper:'倉庫', priest:'祭司', teleporter:'傳送',
    'quest-giver':'任務', recruiter:'招募', guard:'守衛',
  }
  return Object.values(huntWorld.maps).flatMap(map => map.npcs.map(npc => {
    const group = services[npc.role]
    const zone = map.settlement?.name ?? map.name
    const lines: Entry['lines'] = [['位置',zone + '　(' + npc.at.x + ', ' + npc.at.y + ')']]
    switch (npc.role) {
      case 'merchant': lines.push(['商品',npc.stock.map(s => items[s.itemId].name).join('、')]); break
      case 'storekeeper': lines.push(['服務','存入與領取物品']); break
      case 'priest': lines.push(['服務','贖罪與經驗復原']); break
      case 'teleporter':
        lines.push(['服務','據點間傳送'])
        if (map.settlement) lines.push(['傳送至此','到訪後可從其他據點傳送至此，需 ' + map.settlement.teleportFee + ' 金幣。'])
        break
      case 'quest-giver': {
        const jobs = quests.filter(q => q.npc === npc.id)
        const levels = new Set(jobs.map(q => q.level))
        lines.push(['委託',Array.from(levels).join('、') + ' 級職業任務'])
        for (const level of levels) {
          const goals = jobs.filter(q => q.level === level).map(({objective}) => {
            const goal = objective.kind === 'collect' ? '收集' + items[objective.itemId].name : '擊殺' + monsterKinds[objective.monster].name
            return goal + ' × ' + objective.quantity
          })
          lines.push([level + ' 級',[...new Set(goals)].join('、')])
        }
        break
      }
      case 'guard': lines.push(['指引',npc.line]); break
      case 'recruiter': lines.push(['傭兵',npc.offers.map(id => companionKinds[hireEntries[id].kind].name).join('、')]); break
    }
    return {id:npc.id,name:npc.name,group,zone,subtitle:zone + ' · ' + group,lines}
  }))
}
