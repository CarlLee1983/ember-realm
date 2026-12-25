import type { GameEvent } from '../../core/events'
import type { Command, Game, RejectReason } from '../../core/game'
import type { NpcRole } from '../../core/map'
import type { SaveStore } from '../../persistence/save-store'
import { domTheme } from '../theme'
import { mountCompanionBar } from './companion-bar'
import { mountSmithTracker } from './smith-tracker'
import { mountHearthRing } from './hearth-ring'
import { mountStatusBar } from './status-bar'
import { createDialogueWindow } from './dialogue-window'
import { createEnhancePick } from './enhance-pick'
import { createFormWindow } from './form-window'
import { createFerryWindow } from './ferry-window'
import type { UnreadableSave } from './create-screen'
import { createOptionsWindow } from './options-window'
import { createPriestWindow } from './priest-window'
import { createRecruiterWindow } from './recruiter-window'
import { createQuestLogWindow } from './quest-log-window'
import { createQuestWindow } from './quest-window'
import { createResetWindow } from './reset-window'
import type { ServiceWindow } from './service-window'
import { trackViewFrame } from './view-frame'
import { createCharmTeleportWindow, createTeleporterWindow } from './teleport-window'
import './overlay.css'
import { createForgeCharacter } from './forge-book'
import { createForgeSkills } from './skill-window'
import { createForgeShop } from './forge-trade'
import { createForgeStorage } from './vault-window'
import { createForgeBag } from './forge-bag'
import { mountForgeCreate } from './forge-create'
import { mountControls } from './forge-hud'
import './forge.css'
import './journal.css'
import './desk-window.css'
import { createForgeGear } from './forge-gear'
import './forge-gear.css'
import { el } from './dom'
import { onShortcut } from '../shortcut'

const characterWindowCode = 'KeyC'
const optionsWindowCode = 'KeyO'
const inventoryWindowCode = 'KeyI'
const skillWindowCode = 'KeyK'
const questLogWindowCode = 'KeyJ'

export interface Overlay {
  creation?: ReturnType<typeof mountForgeCreate>
  /** 場景每讀到一個核心事件就轉給這裡；走到 NPC 旁邊（npc-interacted）會打開對應的視窗，用了限時傳送道具（teleport-list-opened）會打開傳送清單。 */
  onEvent(event: GameEvent): void
  /** 場景下的指令被核心拒絕時轉給這裡；快捷欄按到屬性重置道具（needs-allocation）就打開重置配點的彈出層，按到強化卷軸（needs-target）就打開背包點選目標，按到變身卷軸（needs-form）就打開形態選單。 */
  onRejected(reason: RejectReason, command: Command): void
}

/** 被拒的使用指令用的是哪種道具：背包的「使用」直接帶道具 id，快捷欄按鍵帶格子、道具在快照的快捷欄裡。 */
function scrollOf(game: Game, command: Command): string | null {
  if (command.type === 'use-item') return command.itemId
  if (command.type !== 'use-hotbar') return null
  const entry = game.snapshot().hotbar[command.slot]
  return entry?.kind === 'item' ? entry.item.id : null
}

/**
 * DOM 覆蓋層：建角畫面、角色資訊、背包、技能、任務紀錄、選項、商店、倉庫、傳送清單、形態選單、任務與 NPC 對話框，以及常駐的同伴列與狀態圖示列。用 DOM 而不用 Phaser 文字，是因為名稱輸入需要
 * 中文輸入法（IME）組字，原生 input 才可靠；覆蓋層只攔自己範圍內的點擊，其餘穿透到畫布。
 */
export function mountOverlay(game: Game, store: SaveStore, unreadable?: UnreadableSave): Overlay {
  const root = el('div', { id: 'overlay' })
  for (const [name, value] of Object.entries(domTheme)) root.style.setProperty(name, value)
  document.body.append(root)
  trackViewFrame(root)
  mountCompanionBar(root, game)
  mountStatusBar(root, game)
  mountSmithTracker(root, game)
  mountHearthRing(root, game)

  const reset = createResetWindow(root, game)
  const enhance = createEnhancePick(root, game)
  const forms = createFormWindow(root, game)
  let bag: ReturnType<typeof createForgeBag>
  const gear = createForgeGear(
    root, game, enhance, (slot, index) => bag.showFor(slot, index),
    (slot, index, source) => bag.followGear(slot, index, source),
  )
  const shop = createForgeShop(root, game, () => bag.showPack())
  const vault = createForgeStorage(root, game, () => bag.showPack())
  bag = createForgeBag(root, game, { openReset: reset.open, openForms: forms.open, enhance, sale: shop.sale, vault: vault.desk, gear })
  const toggles: Readonly<Record<string, () => void>> = {
    KeyE: gear.toggle,
    [characterWindowCode]: createForgeCharacter(root, game, () => gear.open()).toggle,
    [optionsWindowCode]: createOptionsWindow(root, game, store).toggle,
    [inventoryWindowCode]: bag.toggle,
    [skillWindowCode]: createForgeSkills(root, game).toggle,
    [questLogWindowCode]: createQuestLogWindow(root, game).toggle,
  }
  onShortcut(code => toggles[code]?.())

  const creation = game.snapshot().character ? undefined : mountForgeCreate(root, game, store, unreadable)

  const services: Readonly<Record<NpcRole, ServiceWindow>> = {
    merchant: shop,
    storekeeper: vault,
    priest: createPriestWindow(root, game),
    guard: createDialogueWindow(root, game),
    teleporter: createTeleporterWindow(root, game),
    ferryman: createFerryWindow(root, game),
    recruiter: createRecruiterWindow(root, game),
    'quest-giver': createQuestWindow(root, game),
  }
  const charm = createCharmTeleportWindow(root, game)
  const overlay: Overlay = {
    creation,
    onEvent(event) {
      bag.onEvent(event)
      if (event.type === 'teleport-list-opened') charm.open()
      if (event.type === 'npc-interacted') services[event.role].open(event.npcId)
    },
    onRejected(reason, command) {
      if (reason === 'needs-allocation') reset.open()
      if (reason === 'needs-target') {
        const scrollId = scrollOf(game, command)
        if (scrollId !== null) bag.openEnhance(scrollId)
      }
      if (reason === 'needs-form') {
        const scrollId = scrollOf(game, command)
        if (scrollId !== null) forms.open(scrollId)
      }
    },
  }
  mountControls(root, game, toggles, overlay.onRejected)
  return overlay
}
