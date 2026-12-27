import { weaponSlotId } from '../data/equipment'
import type { AssistPreference } from '../data/balance-strategies'
import type { FormModifiers } from '../data/forms'
import { items } from '../data/items'
import { quests } from '../data/quests'
import type { HireStance } from '../data/mercenaries'
import type { TrainingZone } from '../data/zones'
import { questTargetsZone } from './balance-bot-support'
import { selectableForms } from './form-gear'
import type { Command, Game, Snapshot } from './game'

/**
 * 機器人在據點裡做的事（與 balance-bot.ts 同屬非遊戲規則，不計覆蓋率）：接並回報目前練功區有目標的等級任務、到招募官雇傭兵、
 * 用限時傳送道具（免費）或傳送師（付費）回區所屬的據點、上界組穿變身卷軸。每個動作只經核心指令，走到 NPC 旁邊靠 interact。
 * 每個函式回傳「這一步有沒有動作」：true 時呼叫端這一步就結束。
 */
export interface TownDeps {
  readonly game: Game
  readonly send: (command: Command) => boolean
  /** 要雇的傭兵定位；沒給就不雇。 */
  readonly hireStance: HireStance | undefined
  /** 上界組使用變身卷軸時選形態的依據；基準組不變身。 */
  readonly assist: AssistPreference | undefined
  /** 任務回報成功之後（獎勵的技能書要學）。 */
  readonly afterReport: () => void
}

/** 形態的強度，依序比較：攻擊優先的先比攻擊加成，同分再比普攻輸出倍率。 */
const formStrength = ({ attackPercent = 0, attackSpeed = 0 }: FormModifiers, prefer: AssistPreference): readonly [number, number] => {
  const output = (1 + attackPercent / 100) * (1 + attackSpeed / 100)
  return [prefer === 'attackPercent' ? attackPercent : output, output]
}

const questById = new Map(quests.map(quest => [quest.id, quest]))

export function createTownActions({ game, send, hireStance, assist, afterReport }: TownDeps) {
  /** 這一趟進據點後已經被拒絕或試過的動作；離開再進來才重試。 */
  const tried = new Set<string>()

  /** 站在 NPC 旁就執行動作，否則走過去。 */
  function visit(snap: Snapshot, npcId: string, act: () => void) {
    const npc = snap.npcs.find(other => other.id === npcId)
    if (!npc) return
    if (npc.inReach) act()
    else if (snap.player.interactTarget === null) send({ type: 'interact', npcId })
  }

  const questOf = (snap: Snapshot, zone: Pick<TrainingZone, 'shallow' | 'deep'>) =>
    snap.quests.find(quest => {
      const def = questById.get(quest.id)
      return def !== undefined && questTargetsZone(def, zone)
    })

  /** 到據點時換新一輪：之前被拒的動作可以再試一次。 */
  const arrived = () => tried.clear()

  /** 這一區有目標的任務已達成、等著回報。 */
  const questReady = (snap: Snapshot, zone: Pick<TrainingZone, 'shallow' | 'deep'>) => questOf(snap, zone)?.status === 'ready'

  /** 進行中的收集任務要的道具 id；沒有為 null（撿東西時當成需要的）。 */
  const questItem = (snap: Snapshot) => {
    const def = questById.get(snap.quests.find(quest => quest.status === 'active')?.id ?? '')
    return def?.objective.kind === 'collect' ? def.objective.itemId : null
  }

  /** 進行中的擊殺任務要打的怪物種類；沒有為 null（挑獵物時優先打它）。 */
  const questPrey = (snap: Snapshot) => {
    const def = questById.get(snap.quests.find(quest => quest.status === 'active')?.id ?? '')
    return def?.objective.kind === 'kill' ? def.objective.monster : null
  }

  /** 在任務 NPC 所在的據點：可接取（沒有別的進行中任務）就接，達成就回報；NPC 不在這張地圖就不做。 */
  function questStep(snap: Snapshot, zone: Pick<TrainingZone, 'shallow' | 'deep'>): boolean {
    // 換練功區後才湊齊的任務，路過同一據點仍可交回，否則會一直占用任務名額。
    const quest = snap.quests.find(other => other.mapId === snap.mapId && other.status === 'ready') ?? questOf(snap, zone)
    if (!quest || quest.mapId !== snap.mapId || tried.has(quest.id + quest.status)) return false
    const busy = snap.quests.some(other => other.id !== quest.id && (other.status === 'active' || other.status === 'ready'))
    if (quest.status !== 'ready' && (quest.status !== 'available' || busy)) return false
    visit(snap, quest.npcId, () => {
      tried.add(quest.id + quest.status)
      if (send({ type: quest.status === 'ready' ? 'report-quest' : 'accept-quest', questId: quest.id }) && quest.status === 'ready') afterReport()
    })
    return true
  }

  const wantsHire = (snap: Snapshot) => hireStance !== undefined && !snap.companions.some(companion => companion.hireId !== null)
  const hireOffers = (snap: Snapshot) => (snap.npcs.find(npc => npc.role === 'recruiter')?.hires ?? []).filter(offer => offer.stance === hireStance).sort((a, b) => b.price - a.price)

  /** 為雇傭兵留下的金幣：還沒有傭兵、這個據點有買得起或還差錢的契約時，留下最貴那一份的價格。 */
  const hireReserve = (snap: Snapshot) => (wantsHire(snap) ? (hireOffers(snap).find(offer => offer.blocked === null || offer.blocked === 'insufficient-gold')?.price ?? 0) : 0)

  /** 還沒有傭兵就到招募官雇一名階級適合（等級夠、買得起）的最高階。 */
  function hireStep(snap: Snapshot): boolean {
    if (!wantsHire(snap) || tried.has('hire')) return false
    const offer = hireOffers(snap).find(other => other.blocked === null)
    const recruiter = snap.npcs.find(npc => npc.role === 'recruiter')
    if (!offer || !recruiter) {
      tried.add('hire')
      return false
    }
    visit(snap, recruiter.id, () => {
      tried.add('hire')
      send({ type: 'hire', entryId: offer.id })
    })
    return true
  }

  /** 回到區所屬的據點：有未到期的限時傳送道具就用（免費），沒有就在傳送師旁付費；只能去到訪過的據點，付不起就回 false 讓呼叫端走路。 */
  function teleportStep(snap: Snapshot, settlementId: string): boolean {
    const target = snap.settlements.find(settlement => settlement.id === settlementId)
    if (!target || !target.visited || target.here || tried.has('teleport')) return false
    if (snap.inventory.pack.some(entry => items[entry.item.id]?.use?.kind === 'open-teleport') && send({ type: 'teleport', settlementId, source: 'charm' })) return true
    const teleporter = snap.npcs.find(npc => npc.role === 'teleporter')
    if (!teleporter || snap.inventory.gold < target.fee) return false
    visit(snap, teleporter.id, () => {
      tried.add('teleport')
      send({ type: 'teleport', settlementId, source: 'teleporter' })
    })
    return true
  }

  /** 上界組：沒有形態就穿一張變身卷軸，從卷軸與等級選得到的形態（含低階）挑手上武器用得了、加成倍率最高的一種。 */
  function assistStep(snap: Snapshot): boolean {
    if (!assist || snap.form !== null) return false
    const scroll = snap.inventory.pack.find(entry => items[entry.item.id]?.use?.kind === 'transform')
    const use = scroll && items[scroll.item.id]?.use
    if (!scroll || use?.kind !== 'transform' || !snap.character) return false
    const weaponType = snap.inventory.equipment[weaponSlotId]?.[0]?.weaponType
    const weaponClass = weaponType === undefined ? 'melee' : (game.weaponTypes[weaponType]?.damageClass ?? 'melee')
    const [strongest] = selectableForms(game.forms, game.formRules, use.tier, snap.character.level)
      .filter(form => form.weaponClasses.includes(weaponClass))
      .map(form => ({ id: form.id, strength: formStrength(form.modifiers, assist) }))
      .sort((a, b) => b.strength[0] - a.strength[0] || b.strength[1] - a.strength[1])
    return strongest !== undefined && send({ type: 'use-item', itemId: scroll.item.id, formId: strongest.id })
  }

  return { arrived, questReady, questItem, questPrey, questStep, hireReserve, hireStep, teleportStep, assistStep }
}
