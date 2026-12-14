import type { GameEvent } from '../../core/events'
import type { Game } from '../../core/game'
import type { NpcRole } from '../../core/map'
import type { SaveStore } from '../../persistence/save-store'
import { domTheme } from '../theme'
import { createCharacterWindow } from './character-window'
import { createDialogueWindow } from './dialogue-window'
import { createInventoryWindow } from './inventory-window'
import { mountCreateScreen, type UnreadableSave } from './create-screen'
import { createOptionsWindow } from './options-window'
import type { ServiceWindow } from './service-window'
import { createShopWindow } from './shop-window'
import { createStorageWindow } from './storage-window'
import './overlay.css'
import { el } from './dom'

const characterWindowCode = 'KeyC'
const optionsWindowCode = 'KeyO'
const inventoryWindowCode = 'KeyI'

export interface Overlay {
  /** 場景每讀到一個核心事件就轉給這裡；走到 NPC 旁邊（npc-interacted）會打開對應的視窗。 */
  onEvent(event: GameEvent): void
}

/**
 * DOM 覆蓋層：建角畫面、角色資訊、背包、選項、商店、倉庫與 NPC 對話框。用 DOM 而不用 Phaser 文字，是因為名稱輸入需要
 * 中文輸入法（IME）組字，原生 input 才可靠；覆蓋層只攔自己範圍內的點擊，其餘穿透到畫布。
 */
export function mountOverlay(game: Game, store: SaveStore, unreadable?: UnreadableSave): Overlay {
  const root = el('div', { id: 'overlay' })
  for (const [name, value] of Object.entries(domTheme)) root.style.setProperty(name, value)
  document.body.append(root)

  const toggles: Readonly<Record<string, () => void>> = {
    [characterWindowCode]: createCharacterWindow(root, game).toggle,
    [optionsWindowCode]: createOptionsWindow(root, game, store).toggle,
    [inventoryWindowCode]: createInventoryWindow(root, game).toggle,
  }
  window.addEventListener('keydown', event => {
    if (event.repeat || event.isComposing) return
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (event.target instanceof Element && event.target.closest('input, textarea, [contenteditable]')) return
    toggles[event.code]?.()
  })

  if (!game.snapshot().character) mountCreateScreen(root, game, store, unreadable)

  const services: Readonly<Record<NpcRole, ServiceWindow>> = {
    merchant: createShopWindow(root, game),
    storekeeper: createStorageWindow(root, game),
    guard: createDialogueWindow(root, game),
  }
  return {
    onEvent(event) {
      if (event.type !== 'npc-interacted') return
      for (const [role, service] of Object.entries(services)) {
        if (role === event.role) service.open(event.npcId)
        else service.close()
      }
    },
  }
}
