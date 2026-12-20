import { expect, test } from 'vitest'
import type Phaser from 'phaser'
import type { HotbarSlotSnapshot } from '../core/hotbar'
import { HotbarView } from './hotbar-view'
import { GroundItemViews } from './ground-item-views'
import { artUrl, loadArt } from './art'

test('Phaser 每個紋理鍵只載入一張高解析特效、道具或技能圖，DOM 仍可回退原圖', () => {
  const loaded = new Map<string, string>()
  loadArt({ load: { image(key: string, url: string) {
    expect(loaded.has(key)).toBe(false)
    loaded.set(key, url)
  } } } as unknown as Phaser.Scene)
  const files = Object.keys(import.meta.glob('/public/detail/{effects,casts,items,skills}/*.png'))
  expect(files).toHaveLength(580)
  expect(loaded.get('items/tower-epic-lampstaff')).toBe('/detail/items/tower-epic-lampstaff.png')
  expect(loaded.get('items/beacon-wick')).toBe('/detail/items/beacon-wick.png')
  expect(loaded.get('items/salt-glass')).toBe('/detail/items/salt-glass.png')
  expect(loaded.get('items/galelord-mantle')).toBe('/detail/items/galelord-mantle.png')
  for (const file of files) {
    const path = file.slice('/public/detail/'.length, -4)
    const key = /^(effects|casts)\//.test(path) ? 'illustrations/' + path : path
    expect(loaded.get(key)).toBe('/detail/' + path + '.png')
  }
  expect(loaded.get('items/gold')).toBe('/detail/items/gold.png')
  expect(artUrl('items/rusty-sword')).toBe('/art/items/rusty-sword.png')
  expect(artUrl('illustrations/casts/fireball')).toBe('/illustrations/casts/fireball.png')
})

test('金幣保持 32×32，腳底在第 28 列，拾取範圍維持原邊界', () => {
  const image = {
    size: [144, 144], origin: [0.5, 0.5],
    setOrigin(x: number, y: number) { this.origin = [x, y]; return this },
    setDisplaySize(w: number, h: number) { this.size = [w, h]; return this },
  }
  const views = new GroundItemViews({ add: {
    ellipse: () => ({}), image: () => image,
    container: () => ({ setPosition() { return this }, setDepth() {} }),
  } } as unknown as Phaser.Scene)
  views.sync([{ id: 1, x: 0, y: 0, expiresAt: 100, loot: { kind: 'gold', amount: 2 } }])
  expect(image.size).toEqual([32, 32])
  expect(image.origin).toEqual([0.5, 28 / 32])
  expect(views.itemAt({ x: 14, y: -26 }, () => false)).toBe(1)
  expect(views.itemAt({ x: 15, y: -26 }, () => false)).toBeNull()
})

test('快捷欄切換不同解析度的技能與道具後，圖示維持 32×32', () => {
  const decoration = {
    setOrigin: chain, setScrollFactor: chain, setDepth: chain, setInteractive: chain, on: chain,
    setText: chain, setVisible: chain, setColor: chain, setAlpha: chain, clear: chain,
    fillStyle: chain, fillRect: chain, lineStyle: chain, strokeRect: chain,
  }
  function chain() { return decoration }
  const icons: { size: number[] }[] = []
  const hotbar = new HotbarView({ add: {
    graphics: chain, text: chain, zone: chain,
    image() {
      const icon = {
        ...decoration, size: [0, 0],
        setOrigin() { return this }, setScrollFactor() { return this }, setDepth() { return this }, setVisible() { return this },
        setTexture(key: string) { const size = key === 'skills/fireball' ? 144 : 132; this.size = [size, size]; return this },
        setDisplaySize(w: number, h: number) { this.size = [w, h]; return this },
      }
      icons.push(icon)
      return icon
    },
  } } as unknown as Phaser.Scene)
  hotbar.update([{ kind: 'skill', effectiveSkillId: 'fireball', skill: {}, formBlocked: false }] as HotbarSlotSnapshot[], null)
  expect(icons[0].size).toEqual([32, 32])
  hotbar.update([{ kind: 'item', item: { id: 'hp-potion', rarity: 'common' }, quantity: 1 }] as HotbarSlotSnapshot[], null)
  expect(icons[0].size).toEqual([32, 32])
})
