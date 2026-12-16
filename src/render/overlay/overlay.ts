import type { GameEvent } from '../../core/events'
import type { Command, Game, RejectReason } from '../../core/game'
import type { NpcRole } from '../../core/map'
import type { SaveStore } from '../../persistence/save-store'
import { domTheme } from '../theme'
import { createCharacterWindow } from './character-window'
import { createDialogueWindow } from './dialogue-window'
import { createEnhanceWindow } from './enhance-window'
import { createInventoryWindow } from './inventory-window'
import { mountCreateScreen, type UnreadableSave } from './create-screen'
import { createOptionsWindow } from './options-window'
import { createPriestWindow } from './priest-window'
import { createRecruiterWindow } from './recruiter-window'
import { createQuestLogWindow } from './quest-log-window'
import { createQuestWindow } from './quest-window'
import { createResetWindow } from './reset-window'
import { createSkillWindow } from './skill-window'
import type { ServiceWindow } from './service-window'
import { createShopWindow } from './shop-window'
import { createStorageWindow } from './storage-window'
import { createCharmTeleportWindow, createTeleporterWindow } from './teleport-window'
import './overlay.css'
import { el } from './dom'
import { onShortcut } from '../shortcut'

const characterWindowCode = 'KeyC'
const optionsWindowCode = 'KeyO'
const inventoryWindowCode = 'KeyI'
const skillWindowCode = 'KeyK'
const questLogWindowCode = 'KeyJ'

export interface Overlay {
  /** 場景每讀到一個核心事件就轉給這裡；走到 NPC 旁邊（npc-interacted）會打開對應的視窗，用了限時傳送道具（teleport-list-opened）會打開傳送清單。 */
  onEvent(event: GameEvent): void
  /** 場景下的指令被核心拒絕時轉給這裡；快捷欄按到屬性重置道具（needs-allocation）就打開重置配點的彈出層，按到強化卷軸（needs-target）就打開強化視窗。 */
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
 * DOM 覆蓋層：建角畫面、角色資訊、背包、技能、任務紀錄、選項、商店、倉庫、傳送清單、任務與 NPC 對話框。用 DOM 而不用 Phaser 文字，是因為名稱輸入需要
 * 中文輸入法（IME）組字，原生 input 才可靠；覆蓋層只攔自己範圍內的點擊，其餘穿透到畫布。
 */
export function mountOverlay(game: Game, store: SaveStore, unreadable?: UnreadableSave): Overlay {
  const root = el('div', { id: 'overlay' })
  for (const [name, value] of Object.entries(domTheme)) root.style.setProperty(name, value)
  document.body.append(root)

  const reset = createResetWindow(root, game)
  const enhance = createEnhanceWindow(root, game)
  const toggles: Readonly<Record<string, () => void>> = {
    [characterWindowCode]: createCharacterWindow(root, game).toggle,
    [optionsWindowCode]: createOptionsWindow(root, game, store).toggle,
    [inventoryWindowCode]: createInventoryWindow(root, game, reset.open, enhance.open).toggle,
    [skillWindowCode]: createSkillWindow(root, game).toggle,
    [questLogWindowCode]: createQuestLogWindow(root, game).toggle,
  }
  onShortcut(code => toggles[code]?.())

  if (!game.snapshot().character) mountCreateScreen(root, game, store, unreadable)

  const services: Readonly<Record<NpcRole, ServiceWindow>> = {
    merchant: createShopWindow(root, game),
    storekeeper: createStorageWindow(root, game),
    priest: createPriestWindow(root, game),
    guard: createDialogueWindow(root, game),
    teleporter: createTeleporterWindow(root, game),
    recruiter: createRecruiterWindow(root, game),
    'quest-giver': createQuestWindow(root, game),
  }
  const charm = createCharmTeleportWindow(root, game)
  return {
    onEvent(event) {
      enhance.onEvent(event)
      if (event.type === 'teleport-list-opened') {
        for (const service of Object.values(services)) service.close()
        charm.open()
      }
      if (event.type !== 'npc-interacted') return
      charm.close()
      for (const [role, service] of Object.entries(services)) {
        if (role === event.role) service.open(event.npcId)
        else service.close()
      }
    },
    onRejected(reason, command) {
      if (reason === 'needs-allocation') reset.open()
      if (reason === 'needs-target') {
        const scrollId = scrollOf(game, command)
        if (scrollId !== null) enhance.open(scrollId)
      }
    },
  }
}
