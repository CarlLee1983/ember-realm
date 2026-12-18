import { expect, it, vi } from 'vitest'
import type { CharacterSnapshot } from '../../core/character'
import type { InventorySnapshot } from '../../core/inventory'
import { gearFigure } from './forge-figure'

it('紙娃娃優先載入對應身分原圖，失敗只回退至同身分小圖一次', () => {
  vi.stubGlobal('document', { createElement: () => ({
    append() {}, setAttribute(key:string, value:string) { Object.assign(this,{[key]:value}) },
  }) })
  try {
    for (const [classId,gender,weapon,path] of [
      ['warden','female','cinder-blade','poses/hero-ember-female'],
      ['warden','male','cinder-blade','poses/hero-ember'],
      ['ashhunter','male','bow','classes/ashhunter-male'],
      ['ashhunter','female','bow','classes/ashhunter'],
    ] as const) {
      const character = {classId,gender} as CharacterSnapshot
      const inventory = {equipment:{weapon:[{id:weapon}]}} as unknown as InventorySnapshot
      const image = gearFigure(character,inventory)
      expect(image.src).toBe('/detail/'+path+'.png')
      image.onerror?.(new Event('error'))
      expect(image.src).toBe('/illustrations/'+path+'.png')
      expect(image.onerror).toBeNull()
    }
  } finally { vi.unstubAllGlobals() }
})
