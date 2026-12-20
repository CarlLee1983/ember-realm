import { buffUse } from './render/buff-text'
import { hearthRingHint, items, type ItemDef, type ItemUse } from './data/items'
import { adventureClasses } from './adventure'
import { equipmentSlots } from './data/equipment'
import { weaponTypes } from './data/weapons'
import { skills } from './data/skills'
import { quests } from './data/quests'
import { world } from './data/world'
import { huntForm, hunts, huntWorld } from './data/hunts'
import { smithGear } from './data/smith-gear'
import { recipes, recipeOf, reservedFor } from './data/smith'
import { materialSources, workshops } from './smith-sources'
import { armorMaterialLabels, bonusLabels, enhanceClassLabels, statusLabels } from './render/overlay/labels'
import { kindLabels, rarityLabels } from './render/item-labels'
import type { Entry } from './bestiary-data'

function usage(use:ItemUse):string {
  switch (use.kind) {
    case 'buff': return buffUse(use)
    case 'restore': return '恢復 ' + [use.hp && use.hp + ' HP',use.mp && use.mp + ' MP'].filter(Boolean).join('、')
    case 'eat': return '飽食度 +' + use.satiety
    case 'transform': return '變為第 ' + use.tier + ' 階以下形態，包含同階，持續 ' + use.durationMs/1000 + ' 秒。須符合形態等級。'
    case 'learn-skill': return '學習「' + skills[use.skillId].name + '」 · ' + skills[use.skillId].description
    case 'enhance': return '強化' + enhanceClassLabels[use.enhanceClass] + (use.blaze ? '，成功時提升 1 至 3 階' : '')
    case 'return-to-settlement': return '回到目前區域綁定的據點'
    case 'reset-attributes': return '重新分配屬性點'
    case 'grant-points': return '增加屬性點，每位角色有使用上限'
    case 'open-teleport': return '開啟據點傳送清單'
  }
}

function describe(d: ItemDef):Entry['lines'] {
  const lines:Entry['lines'] = []
  if (d.use) lines.push(['用途',usage(d.use)])
  if (d.use?.kind === 'buff') {
    if (d.use.bonuses?.attackSpeed || d.use.bonuses?.moveSpeed) lines.push(['加速','不同組可疊加，攻速與移速各以 2 倍為限。'])
    lines.push(['規則',(d.classRestriction ? '依本職判定，變身不改資格。' : '全職業可用。') + '重複使用刷新時間，死亡清除。'])
  }
  if (d.quest) lines.push(['用途','進行對應任務且尚未收齊時才會掉落'])
  else if (d.kind === 'misc') lines.push(['用途','可賣給商人換取金幣'])
  const weapon = d.weaponType && weaponTypes[d.weaponType]
  if (weapon) lines.push(['武器',[weapon.name,(d.range ?? weapon.range) + ' 格',(d.intervalMs ?? weapon.intervalMs)/1000 + ' 秒出手'].join(' · ')])
  if (d.ammo) {
    const hit = d.ammo.onHit
    lines.push(['彈藥','命中追加 ' + d.ammo.damage + ' 傷害' + (hit ? '，可能附加' + statusLabels[hit.status] + ' ' + hit.durationMs/1000 + ' 秒' : '')])
  }
  if (d.bonuses) lines.push(['能力',Object.entries(d.bonuses).map(([k,n]) => bonusLabels[k as keyof typeof bonusLabels] + (n > 0 ? ' +' : ' ') + n).join('、')])
  if (d.minLevel || d.classRestriction) lines.push(['條件',[d.minLevel && d.minLevel + ' 級',d.classRestriction?.map(key => adventureClasses[key].name).join('、')].filter(Boolean).join(' · ')])
  if (d.slot) lines.push(['部位',[equipmentSlots.find(s => s.id === d.slot)?.name,d.armorMaterial && armorMaterialLabels[d.armorMaterial]].filter(Boolean).join(' · ')])
  if (d.timed) lines.push(['時限',d.timed.durationMs / 60000 + ' 分鐘'])
  lines.push(['攜帶','重量 ' + d.weight + (d.bound || d.quest ? ' · 綁定' : ' · 基準價 ' + d.price)])
  return lines
}

export function inventory():Entry[] {
  const entries:Entry[] = []
  const maps = Object.values(world.maps)
  const contacts = new Map(maps.flatMap(map => map.npcs.map(npc => [npc.id, (map.settlement?.name ?? map.name) + ' · ' + npc.name] as const)))
  const shops = maps.flatMap(m => m.npcs.flatMap(n => n.role === 'merchant' ? [{name:contacts.get(n.id)!,stock:n.stock}] : []))
  for (const [id,d] of Object.entries(items)) {
    const lines = describe(d)
    if (id === 'hearth-ring') {
      lines.push(['用途',hearthRingHint],['規則','任一戒指欄穿戴即可。每次記點可返回一次，不消耗戒指。'],['初始','新角色已穿戴'])
    }
    const uses = recipes.filter(recipe => reservedFor(recipe.id,id))
    if (uses.length) lines.push(['製作用途',uses.map(recipe => items[recipe.itemId].name + '（需 ' + reservedFor(recipe.id,id) + '）').join('、')])
    const recipe = recipeOf(id)
    if (recipe) {
      const inputs = recipe.materials.map(m => items[m.itemId].name + ' ×' + m.quantity)
      lines.push(['製作',(smithGear[id] ? '製作專屬 · ' : '') + [...inputs,recipe.fee + ' 金幣'].join('、')])
      lines.push(['工坊',workshops.map(s => s.mapName + ' · ' + s.name + '（' + s.x + ', ' + s.y + '）').join('、')])
    }
    const tables = new Set<string>()
    const merchants = shops.flatMap(shop => shop.stock.filter(s => s.itemId === id).map(({price}) => {
      if (typeof price === 'number') return shop.name + '（原價 ' + price + '）'
      tables.add(price.map(row => row.fromLevel + ' 級起 ' + row.price + ' 金幣').join('、'))
      return shop.name
    }))
    if (merchants.length) lines.push(['購買',merchants.join('、')])
    for (const table of tables) lines.push(['原價（依最高等級）',table])
    const starters = Object.values(adventureClasses).filter(({starterKit:k}) => k.items.some(i => i.itemId === id) || k.equipped?.includes(id) || k.ammo?.itemId === id)
    if (id !== 'hearth-ring' && starters.length) lines.push(['初始',starters.map(c => c.name).join('、')])
    if (d.quest) {
      const objectives = new Set<string>()
      for (const { objective, npc, level } of quests) {
        if (objective.kind !== 'collect' || objective.itemId !== id) continue
        objectives.add(contacts.get(npc) + '（' + level + ' 級，需 ' + objective.quantity + ' 件）')
      }
      for (const contact of objectives) lines.push(['接取與回報',contact])
    }
    const rewards = quests.filter(q => q.rewards.some(r => r.itemId === id))
    if (rewards.length) lines.push(['獎勵',rewards.map(q => q.name).join('、')])
    const sources = materialSources(id).filter(s => !huntForm(s.kind))
    if (sources.length) {
      const places = [...new Set(sources.map(s => s.mapName))]
      const monsters = [...new Set(sources.map(s => s.name))]
      lines.push(['出沒',places.join('、')],['掉落',monsters.join('、')])
    }
    const quarry = hunts.filter(h => h.scrollId === id)
    if (quarry.length) lines.push(['獵物必掉',quarry.map(h => h.name + '（' + huntWorld.maps[h.mapId].name + ' ' + h.at.x + ', ' + h.at.y + '）').join('、')])
    const group = d.quest ? '任務道具' : d.use?.kind === 'learn-skill' ? '技能書' : kindLabels[d.kind]
    const pair:Entry['pair'] = d.use?.kind === 'restore'
      ? {folder:'effects',id:d.use.hp ? 'heal' : 'mana',titles:['藥水','特效']}
      : undefined
    entries.push({id,name:d.name,group,subtitle:rarityLabels[d.rarity] + ' · ' + group,lines,pair})
  }
  return [{id:'gold',name:'金幣',group:'貨幣',subtitle:'通用貨幣',lines:[['用途','購買物品、雇用傭兵與支付傳送費用'],['取得','販賣物品或拾取怪物掉落的金幣']]},...entries]
}
