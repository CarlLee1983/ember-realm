import { blocksActing } from '../../core/encumbrance'
import type { InventorySnapshot } from '../../core/inventory'
import { tileOf, type Point } from '../../core/map'
import { toLocal } from '../../core/overland'
import type { HearthMark } from '../../core/hearth-ring'
import type { World } from '../../core/world'
import type { WeaponTypes } from '../../data/weapons'
import { ammoDisplay } from '../ammo-display'
import { savedPlace } from '../place-name'

export function ringAction(world: World, mapId: string, rings: readonly ({ id: string } | null)[], mark?: HearthMark) {
  if (!rings.some(item => item?.id === 'hearth-ring')) return 'hidden'
  if (!world.maps[mapId].settlement) return 'home'
  return mark ? 'return' : 'idle'
}

export const ringPlace = savedPlace

export function ringArrival(world: World, mapId: string, player: Point, mark: HearthMark) {
  const { x, y } = toLocal(world, mapId, tileOf(player))
  const place = ringPlace(world, { mapId, x, y })
  if (world.maps[mapId].settlement) return '已抵達' + place + '・已記下' + ringPlace(world, mark)
  const moved = x !== mark.x || y !== mark.y
  return (moved ? '原點被佔用，' : '') + '已返回' + place + '・記點已用完'
}

export function supplyHint(inventory: InventorySnapshot, weapons: WeaponTypes) {
  const { load, pack, ammo } = inventory
  if (blocksActing(load)) {
    const reason = load === 'full' ? '滿載' : '超重'
    return reason + '，無法攻擊或施法。按 R 回城賣貨或存倉，再按 R 回到這裡'
  }
  if (ammoDisplay(inventory, weapons)?.warn) {
    const reason = ammo ? '箭矢不足' : '未裝箭矢'
    const spare = pack.find(({ item }) => item.ammo?.category === 'arrow')
    if (spare) return reason + '，按 Tab 開背包，雙擊' + spare.item.name + '裝上'
    return reason + '。按 R 回城買箭，再按 R 回到這裡'
  }
  return load === 'heavy' ? '背包偏重，已停止自然回復' : ''
}
