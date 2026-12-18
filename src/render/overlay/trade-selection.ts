import type { PackEntrySnapshot } from '../../core/inventory'
import { reservedFor } from '../../data/smith'

export function saleRows(pack: readonly PackEntrySnapshot[], trackedRecipeId?: string) {
  const rows = new Map<string, PackEntrySnapshot & { key:string }>()
  for (const entry of pack) {
    const key = entry.item.id + ':' + entry.item.enhancement
    rows.set(key, { ...entry, key, quantity: (rows.get(key)?.quantity ?? 0) + entry.quantity })
  }
  return [...rows.values()].map(row => {
    const reserved = row.item.enhancement === 0 ? Math.min(row.quantity, reservedFor(trackedRecipeId, row.item.id)) : 0
    return {...row, reserved, available: row.quantity - reserved}
  })
}
