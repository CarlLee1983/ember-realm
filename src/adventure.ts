import { classes, type Classes } from './data/classes'
import { type HotbarEntry } from './data/hotbar'
import { equipmentSlots } from './data/equipment'
import { items } from './data/items'

/** 新冒險補給。保留所有綁定和第一頁的卷軸欄，找不到空位仍可從背包使用。 */
function addPotions(
  classId: string,
  pack: { itemId: string; quantity: number; enhancement?: number }[],
  hotbar: ({ kind: string; itemId?: string } | null)[],
) {
  const special = Object.keys(items).find(id => {
    const item = items[id]
    return item?.use?.kind === 'buff' && item.use.group === 'class-haste' && item.classRestriction?.includes(classId)
  })
  for (const itemId of ['green-potion', special]) {
    if (!itemId || pack.some(entry => entry.itemId === itemId)) continue
    pack.push({ itemId, quantity: 3, enhancement: 0 })
    const slot = hotbar.findIndex((entry, i) => entry === null && i !== 7)
    if (slot >= 0) hotbar[slot] = { kind: 'item', itemId }
  }
}

export function withExpeditionGear(classes: Classes): Classes {
  return Object.fromEntries(Object.entries(classes).map(([id, def]) => {
    const equipped = [...(def.starterKit.equipped ?? [])]
    const rings = equipped.filter(key => items[key]?.slot === 'ring')
    const capacity = equipmentSlots.find(slot => slot.id === 'ring')!.capacity
    if (rings.length < capacity && !rings.includes('hearth-ring')) equipped.push('hearth-ring')
    if (id === 'warden' && !equipped.some(key => items[key]?.slot === 'weapon')) equipped.push('rusty-sword')
    const pack = def.starterKit.items.map(row =>
      id === 'flamespeaker' && row.itemId === 'mp-potion' ? { ...row, quantity: 40 } : row)
    let ammo = def.starterKit.ammo
    if (id === 'ashhunter' && ammo?.itemId === 'ash-arrow') {
      ammo = { ...ammo, quantity: items['ash-arrow'].ammo!.stackLimit }
    }
    const hotbar: (HotbarEntry | null)[] = [...def.starterKit.hotbar]
    addPotions(id, pack, hotbar)
    return [id, { ...def, starterKit: { ...def.starterKit, items: pack, hotbar, equipped, ammo } }]
  }))
}

export function withExpeditionCapacity(classes: Classes): Classes {
  return Object.fromEntries(Object.entries(classes).map(([id, def]) => [
    id, { ...def, expeditionCarry: true },
  ]))
}

/** 補給只在建角時加入，負重規則與步行節奏也適用於舊角色。 */
export const adventureClasses: Classes = Object.fromEntries(
  Object.entries(withExpeditionCapacity(withExpeditionGear(classes))).map(([id, def]) => [id, { ...def, walkStepMs: 240 }]),
)
