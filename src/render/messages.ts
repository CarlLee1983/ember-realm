import { levelCap } from '../core/character'
import type { Actor, GameEvent } from '../core/events'
import { enhancedName } from '../core/items'
import type { Loot } from '../core/loot'
import type { StatusKind } from '../core/status'
import { loadMessages, rarityLabels } from './item-labels'
import { deathGradeLabels, rejectMessages, reputationLabels, statusLabels } from './overlay/labels'
import { epicDrop, notableDrop, notableExpiry } from './notable'
import { goldColor, loadColors, rarityColors, textColors } from './theme'

/** 訊息欄的一行：道具相關的行用稀有度（或金幣）的顏色。 */
export interface Message {
  readonly text: string
  readonly color: string
}

/** 太頻繁或有專屬畫面的狀態不進訊息欄：形態有形態變更事件，連擊與烙痕每次出手都會變。 */
const quietStatuses: readonly StatusKind[] = ['form', 'combo', 'brand']

const plain = (text: string): Message => ({ text, color: textColors.body })

const colorOf = (loot: Loot) => (loot.kind === 'gold' ? goldColor : rarityColors[loot.rarity])

function lootText(loot: Loot): string {
  if (loot.kind === 'gold') return `金幣 ×${loot.amount}`
  return loot.quantity > 1 ? `${enhancedName(loot)} ×${loot.quantity}` : enhancedName(loot)
}

/** 事件對應的訊息欄文字；沒有要顯示的事件回傳 null。monsterName 把怪物 id 轉成名稱。 */
export function describeEvent(event: GameEvent, monsterName: (id: number) => string): Message | null {
  switch (event.type) {
    case 'attack': {
      const { attacker, target, hit, damage, magic } = event
      if (attacker.kind === 'player') {
        const name = actorName(target, monsterName)
        if (magic) return plain(`你的法術擊中${name}，造成 ${damage} 點傷害`)
        return plain(hit ? `你攻擊${name}，造成 ${damage} 點傷害` : `你的攻擊沒有命中${name}`)
      }
      const name = actorName(attacker, monsterName)
      if (target.kind === 'companion' || attacker.kind === 'companion') {
        const who = actorName(target, monsterName)
        if (magic) return plain(`${name}的法術擊中${who}，造成 ${damage} 點傷害`)
        return plain(hit ? `${name}攻擊${who}，造成 ${damage} 點傷害` : `${name}的攻擊沒有命中${who}`)
      }
      if (magic) return plain(`${name}的法術擊中你，造成 ${damage} 點傷害`)
      return plain(hit ? `${name}攻擊你，造成 ${damage} 點傷害` : `${name}的攻擊沒有命中你`)
    }
    case 'attack-stopped':
      return { text: rejectMessages[event.reason], color: textColors.damageTaken }
    case 'ammo-spent':
      return null
    case 'ammo-low':
      return { text: `${event.name}只剩 ${event.remaining} 支，記得補給`, color: textColors.damageTaken }
    case 'killed':
      return plain(`你擊倒了${monsterName(event.monsterId)}`)
    case 'exp-gained':
      return plain(`獲得 ${event.amount} 點經驗`)
    case 'level-up':
      return plain(event.pointsGained > 0 ? `升級了！現在是 ${event.newLevel} 級，獲得 ${event.pointsGained} 點屬性點` : `升級了！現在是 ${event.newLevel} 級`)
    case 'level-cap-reached':
      return plain(`已達等級上限 ${levelCap} 級，不再累積經驗`)
    case 'player-died':
      return plain(`你倒下了（${deathGradeLabels[event.grade]}），在城鎮重生`)
    case 'experience-restored':
      return plain(`祭司為你復原了 ${event.exp} 點經驗，花費 ${event.gold} 金幣，你現在是 ${event.levelAfter} 級`)
    case 'atoned':
      return plain(`祭司為你贖罪，花費 ${event.gold} 金幣，聲望補了 ${event.delta} 點，現在是 ${event.value}（${reputationLabels[event.tier]}）`)
    case 'reputation-changed':
      return event.tierChanged ? plain(`你的聲望變成了${reputationLabels[event.tier]}（${event.value}）`) : null
    case 'recovery-expired':
      return plain('一筆經驗復原紀錄過期了，損失的經驗拿不回來了')
    case 'loot-bagged': {
      const rare = notableDrop(event)
      const badge = rare ? `【${rarityLabels[rare.rarity]}掉寶】` : ''
      const text = `${badge}${lootText(event.loot)} 自動收進背包`
      return { text: epicDrop(event) ? `★★${text}★★` : text, color: colorOf(event.loot) }
    }
    case 'pickup-refused':
    case 'loot-dropped': {
      if (event.reason) {
        const gold = event.reason === 'gold-cap'
        const text = `${gold ? '金幣將超過上限' : '負重不足'}，${lootText(event.loot)} 留在地上，${gold ? '花用金幣' : '減重'}後點擊拾取`
        return { text, color: textColors.damageTaken }
      }
      const epic = epicDrop(event)
      if (epic) return { text: `★★【${rarityLabels[epic.rarity]}掉寶】${enhancedName(epic)}掉在地上了！★★`, color: colorOf(epic) }
      const drop = notableDrop(event)
      return drop && { text: `【${rarityLabels[drop.rarity]}掉寶】${enhancedName(drop)}掉在地上了！`, color: colorOf(drop) }
    }
    case 'picked-up':
      return { text: `你撿起了${lootText(event.loot)}`, color: colorOf(event.loot) }
    case 'item-expired': {
      const expired = notableExpiry(event)
      return expired && { text: `${enhancedName(expired)}消失在地上了`, color: colorOf(expired) }
    }
    case 'dropped':
      return { text: `你丟下了${lootText(event.loot)}`, color: colorOf(event.loot) }
    case 'equipped':
      return { text: `你穿上了${enhancedName(event)}`, color: rarityColors[event.rarity] }
    case 'unequipped':
      return { text: `你卸下了${enhancedName(event)}`, color: rarityColors[event.rarity] }
    case 'encumbrance-changed':
      return { text: loadMessages[event.load], color: loadColors[event.load] }
    case 'satiety-low':
      return { text: '你餓了，自然回復停止：吃點東西吧', color: textColors.levelUp }
    case 'map-changed':
      return plain(`進入${event.name}`)
    case 'settlement-discovered':
      return plain(`發現據點：${event.name}`)
    case 'stairs-found':
      return plain(`已找到通往${event.name}的${event.direction === 'up' ? '上' : '下'}樓口`)
    case 'dungeon-layout-moved':
      return plain('地城格局已改變，你回到了本層入口')
    case 'continent-layout-moved':
      return plain('大陸地形已改變，你回到了本區入口')
    case 'teleported':
      return plain(event.gold > 0 ? `你被傳送到${event.name}，花費 ${event.gold} 金幣` : `你被傳送到${event.name}`)
    case 'boarded-boat':
      return plain(`你搭船到了${event.name}，花費 ${event.gold} 金幣`)
    case 'timed-item-expired':
      return { text: `${event.name}到期消失了`, color: rarityColors[event.rarity] }
    case 'zone-entered':
      return plain(`進入${event.name}（${event.from} 到 ${event.to} 級）`)
    case 'quest-accepted':
      return plain(`接取了任務：${event.name}`)
    case 'quest-progress':
      return plain(event.done ? `任務「${event.name}」目標達成（${event.current}／${event.required}），回去回報吧` : `任務「${event.name}」進度 ${event.current}／${event.required}`)
    case 'quest-completed':
      return plain(`完成了任務：${event.name}，獲得 ${event.rewards.map(reward => (reward.quantity > 1 ? `${enhancedName(reward)} ×${reward.quantity}` : enhancedName(reward))).join('、')}`)
    case 'quest-abandoned':
      return plain(`放棄了任務：${event.name}`)
    case 'boss-killed':
      return plain(`${monsterName(event.monsterId)}被擊倒了，${event.respawnMs / 60_000} 分鐘後再現`)
    case 'npc-interacted':
    case 'teleport-list-opened':
    case 'monster-respawned':
    case 'save-due':
      return null
    case 'skill-used':
      return plain(`你使用了${event.name}`)
    case 'recovered':
      return plain(`你回復了 ${[...(event.hp > 0 ? [`${event.hp} 點 HP`] : []), ...(event.mp > 0 ? [`${event.mp} 點 MP`] : [])].join('、') || '0 點'}`)
    case 'dashed':
      return plain('你向目標衝刺')
    case 'companion-spawned':
      return plain(`${event.name}出現在你身旁`)
    case 'hired':
      return plain(event.renewed ? `你花 ${event.gold} 金幣替${event.name}續約` : `你花 ${event.gold} 金幣雇用了${event.name}`)
    case 'companion-died':
      return plain(`${event.name}倒下了`)
    case 'companion-dismissed':
      return plain(event.reason === 'command' ? `你解散了${event.name}` : `你倒下了，${event.name}消散了`)
    case 'companion-expired':
      return plain(`${event.name}的時限到了，消失了`)
    case 'monster-spell-started':
      return plain(`${monsterName(event.monsterId)}開始施放${event.name}，快離開範圍`)
    case 'monster-spell':
      return plain(`${monsterName(event.monsterId)}施放了${event.name}`)
    case 'buff-started':
      return plain(`${event.name}生效，持續 ${event.durationMs / 1000} 秒`)
    case 'buff-ended':
      return plain(`${event.name}的效果結束了`)
    case 'status-applied':
      if (quietStatuses.includes(event.status)) return null
      return plain(`${actorName(event.target, monsterName)}${event.target.kind === 'player' ? '受到' : '陷入'}${statusLabels[event.status]}，持續 ${event.durationMs / 1000} 秒`)
    case 'status-ended':
      if (quietStatuses.includes(event.status)) return null
      return plain(`${actorName(event.target, monsterName)}的${statusLabels[event.status]}結束了`)
    case 'form-changed':
      return plain(event.name === null ? '你的形態解除了' : `你變身成${event.name}`)
    case 'shield-absorbed':
      return plain(`護盾吸收了 ${event.amount} 點傷害，還剩 ${event.remaining} 點`)
    case 'counter-struck':
      return plain(`你迴避並反擊了${monsterName(event.monsterId)}，造成 ${event.damage} 點傷害`)
    case 'skill-learned':
      return plain(`你學會了${event.name}`)
    case 'item-used':
      return { text: itemUsedText(event), color: rarityColors[event.rarity] }
    case 'points-gained':
      return plain(`獲得 ${event.points} 點屬性點`)
    case 'returned-to-settlement':
      return plain('你回到了城鎮')
    case 'returned-to-hunt':
      return plain(`你已返回${event.name}（${event.x}, ${event.y}）`)
    case 'transaction':
      return { text: transactionText(event), color: rarityColors[event.rarity] }
    case 'enhanced':
      return event.result === 'success'
        ? { text: `強化成功！${enhancedName(event.item)} → +${event.after}`, color: textColors.enhanceSuccess }
        : { text: `強化失敗，${enhancedName(event.item)}毀損了`, color: textColors.damageTaken }
  }
}

/** 死亡的損失明細，飽食度列實際扣除的點數。 */
export function describeDeathLoss(event: GameEvent): readonly Message[] {
  if (event.type !== 'player-died') return []
  const { expLost, satietyLost, levelBefore, levelAfter, dropped, recordId } = event
  return [
    ...(expLost === 0 && !satietyLost && !dropped ? [plain('這次死亡沒有任何損失')] : []),
    ...(satietyLost > 0 ? [plain(`飽食度減少 ${satietyLost} 點`)] : []),
    ...(expLost > 0 ? [plain(`損失了 ${expLost} 點經驗`)] : []),
    ...(levelAfter < levelBefore ? [plain(`等級從 ${levelBefore} 級降到 ${levelAfter} 級`)] : []),
    ...(recordId !== null ? [plain('到城鎮的祭司處付金幣，可以復原損失的經驗')] : []),
    ...(dropped ? [{ text: `${enhancedName(dropped)}從你身上掉落在死亡的地點，記得去撿回來`, color: rarityColors[dropped.rarity] }] : []),
  ]
}

function itemUsedText({ name, hp, mp, satiety }: Extract<GameEvent, { type: 'item-used' }>): string {
  const restored = [...(hp > 0 ? [`${hp} 點 HP`] : []), ...(mp > 0 ? [`${mp} 點 MP`] : []), ...(satiety > 0 ? [`${satiety} 點飽食度`] : [])]
  return restored.length > 0 ? `你使用了${name}，回復 ${restored.join('、')}` : `你使用了${name}`
}

function transactionText({ action, name, enhancement, quantity, gold }: Extract<GameEvent, { type: 'transaction' }>): string {
  const shown = enhancedName({ name, enhancement })
  const item = quantity > 1 ? `${shown} ×${quantity}` : shown
  switch (action) {
    case 'craft':
      return `你付了 ${gold} 金幣工錢，製成 ${item}`
    case 'buy':
      return `你花了 ${gold} 金幣買下 ${item}`
    case 'sell':
      return `你賣掉了 ${item}，得到 ${gold} 金幣`
    case 'deposit':
      return `你把 ${item} 存進倉庫`
    case 'withdraw':
      return `你從倉庫取出 ${item}`
  }
}

function actorName(actor: Actor, monsterName: (id: number) => string): string {
  if (actor.kind === 'player') return '你'
  return actor.kind === 'companion' ? '同伴' : monsterName(actor.id)
}
