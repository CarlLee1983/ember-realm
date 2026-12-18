import { prepareFrames, preparingFrames } from './render/frame-preload'
import type { Game, Snapshot } from './core/game'
import { recipes, recipeOf, reservedFor } from './data/smith'
import { hunts } from './data/hunts'

// 場景和按鍵使用不同的 Game 包裝，展開 session 時保留同一份顯示狀態。
const presentation = Symbol('loot presentation')
type PlaySession = Game & {
  [presentation]?: {
    mapId?: string
    rawSnapshot: Game['snapshot']
    pendingItems: Map<string, number>
    items: Snapshot['groundItems']
  }
}

// 場景先取得核心狀態，排完本幀命中後才扣除待播卷軸與獵材。存檔保留完整入袋數量。
export function rawFrame(game: PlaySession) {
  return game[presentation]?.rawSnapshot() ?? game.snapshot()
}

function availableSnapshot(snapshot: Snapshot, pending: ReadonlyMap<string, number>): Snapshot {
  if (!pending.size) return snapshot
  const { inventory } = snapshot
  // 待播只遮蔽可用數量，負重與行動限制立即反映核心已收下的物品。
  const pack = inventory.pack.flatMap(entry => {
    const hidden = Math.min(entry.quantity, pending.get(entry.item.id) ?? 0)
    if (!hidden) return [entry]
    return hidden === entry.quantity ? [] : [{...entry, quantity:entry.quantity - hidden}]
  })
  const hotbar = snapshot.hotbar.map(slot => {
    if (slot?.kind !== 'item' || !pending.has(slot.item.id)) return slot
    return {...slot, quantity:pack.find(entry => entry.item.id === slot.item.id)?.quantity ?? 0}
  })
  return {...snapshot, hotbar, inventory:{...inventory, pack}}
}

const delayedItemIds = new Set([
  ...hunts.map(entry => entry.scrollId),
  ...recipes.flatMap(recipe => recipe.materials.map(material => material.itemId)),
])

export function presentLoot(game: PlaySession, snapshot: Snapshot, items: Snapshot['groundItems'], pendingBagged?: (itemId: string) => number) {
  const view = game[presentation]
  if (!view) return snapshot
  for (const id of delayedItemIds) {
    const count = pendingBagged?.(id) ?? 0
    if (count === (view.pendingItems.get(id) ?? 0)) continue
    if (count) view.pendingItems.set(id, count)
    else view.pendingItems.delete(id)
  }
  view.mapId = snapshot.mapId
  view.items = items
  return availableSnapshot(snapshot, view.pendingItems)
}

export function visibleLoot(game: PlaySession, snapshot: Snapshot) {
  const view = game[presentation]
  if (!view) return snapshot.groundItems
  if (view.mapId !== snapshot.mapId) return []
  if (view.items === snapshot.groundItems) return view.items
  const shown = new Set(view.items.map(item => item.id))
  return snapshot.groundItems.filter(item => shown.has(item.id))
}

export const readingGuide = () => !!document.querySelector('dialog.bestiary[open]')
export const gameplayPaused = () => preparingFrames() ||
  !!document.querySelector('#enter-world, dialog.ember-atlas[open], dialog.bestiary[open]')

/** 只暫停遊戲時鐘，關閉圖鑑或世界地圖後不補算停留時間。 */
export function playSession(game: Game): Game {
  const pendingItems = new Map<string, number>()
  const session: PlaySession = {
    ...game,
    [presentation]: { items: [], rawSnapshot: game.snapshot, pendingItems },
    snapshot: () => availableSnapshot(game.snapshot(), pendingItems),
    dispatch(command) {
      const before = command.type === 'use-hotbar' ? game.snapshot() : undefined
      if (pendingItems.size && (command.type === 'use-hotbar' || command.type === 'use-item' ||
          command.type === 'drop' || command.type === 'sell' || command.type === 'deposit' ||
          command.type === 'sell-batch' || command.type === 'craft')) {
        const shown = availableSnapshot(before ?? game.snapshot(), pendingItems)
        const visibleCount = (id: string) => shown.inventory.pack.find(entry => entry.item.id === id)?.quantity ?? 0
        const unavailable = ({itemId, quantity = 1}: {itemId: string; quantity?: number}) =>
          pendingItems.has(itemId) && visibleCount(itemId) < quantity
        if (command.type === 'craft') {
          if (recipeOf(command.recipeId)?.materials.some(unavailable)) return {ok:false, reason:'missing-materials'}
        } else if (command.type === 'sell' || command.type === 'sell-batch') {
          const lines = command.type === 'sell' ? [command] : command.lines
          if (Array.isArray(lines)) for (const line of lines) {
            if (!line || !pendingItems.has(line.itemId)) continue
            const remaining = visibleCount(line.itemId) - (line.quantity ?? 1)
            if (remaining < 0) return {ok:false, reason:'item-not-found'}
            if (remaining < reservedFor(shown.trackedRecipeId, line.itemId))
              return {ok:false, reason:'material-reserved'}
          }
        } else if (command.type === 'use-hotbar') {
          const slot = shown.hotbar[command.slot]
          if (slot?.kind === 'item' && unavailable({itemId:slot.item.id})) return {ok:false, reason:'item-not-found'}
        } else if (unavailable(command)) return {ok:false, reason:'item-not-found'}
      }
      if (command.type === 'pick-up' && !visibleLoot(session, game.snapshot()).some(item => item.id === command.groundItemId))
        return {ok:false, reason:'ground-item-not-found'}
      const result = game.dispatch(command)
      // 技能可能當場擊殺。在下一幀接手前只暫扣本次淨增量，讓場景依原順序讀取事件。
      if (result.ok && command.type === 'use-hotbar' && before?.hotbar[command.slot]?.kind === 'skill') {
        for (const {item, quantity} of game.snapshot().inventory.pack) {
          if (!delayedItemIds.has(item.id)) continue
          const previous = before.inventory.pack.find(entry => entry.item.id === item.id)?.quantity ?? 0
          const gained = quantity - previous
          if (gained > 0) pendingItems.set(item.id, (pendingItems.get(item.id) ?? 0) + gained)
        }
      }
      if (result.ok && command.type === 'create-character') void prepareFrames(game.snapshot())
      return result
    },
    advance(ms) {
      if (!gameplayPaused()) game.advance(ms)
    },
    drainEvents() {
      const events = game.drainEvents()
      if (events.some(event => event.type === 'map-changed')) void prepareFrames(game.snapshot())
      return events
    },
  }
  return session
}
