import type Phaser from 'phaser'
import { expect, test } from 'vitest'
import { hotbarSize, type HotbarSlotSnapshot } from '../core/hotbar'
import { hotbarPages } from './hotbar-page'
import { HotbarView } from './hotbar-view'
import { hudLayout, textColors } from './theme'

function harness() {
  const calls = { text: 0, changedText: 0, color: 0, texture: 0, resize: 0, clear: 0, borders: 0 }
  class Drawable {
    text = ''
    texture = { key: '__DEFAULT' }
    visible = true
    alpha = 1
    height = 0
    constructor(readonly style = { color: '' }) {}
    chain() { return this }
    setOrigin = this.chain
    setScrollFactor = this.chain
    setDepth = this.chain
    setInteractive = this.chain
    on = this.chain
    fillStyle = this.chain
    lineStyle = this.chain
    strokeRect() { calls.borders++; return this }
    clear() { calls.clear++; this.height = 0; return this }
    fillRect(_x: number, _y: number, _w: number, h: number) { this.height = h; return this }
    setText(value: string) {
      calls.text++
      if (this.text !== value) calls.changedText++
      this.text = value
      return this
    }
    setColor(value: string) { calls.color++; this.style.color = value; return this }
    setTexture(key: string) { calls.texture++; this.texture.key = key; return this }
    setDisplaySize() { calls.resize++; return this }
    setVisible(value: boolean) { this.visible = value; return this }
    setAlpha(value: number) { this.alpha = value; return this }
  }
  const icons: Drawable[] = [], labels: Drawable[] = [], graphics: Drawable[] = []
  const add = {
    zone: () => new Drawable(),
    image: () => icons[icons.length] = new Drawable(),
    graphics: () => graphics[graphics.length] = new Drawable(),
    text: (_x: number, _y: number, _s: string, style: { color: string }) => labels[labels.length] = new Drawable(style),
  }
  const view = new HotbarView({ add } as unknown as Phaser.Scene)
  const slots: HotbarSlotSnapshot[] = Array(hotbarSize).fill(null)
  return { view, slots, icons, labels, calls, shades: graphics[1] }
}

const potion = (quantity: number) => ({ kind: 'item', item: { id: 'hp-potion', rarity: 'common' }, quantity }) as HotbarSlotSnapshot
const skill = (cooldownRemainingMs: number, formBlocked = false) => ({
  kind: 'skill', effectiveSkillId: 'fireball', skill: { cooldownMs: 2000, cooldownRemainingMs }, formBlocked,
}) as HotbarSlotSnapshot

test('相同畫面連續更新 60 幀不重寫文字、圖示或重畫底框與遮罩', () => {
  const { view, slots, calls } = harness()
  const draw = () => {
    slots[0] = potion(37)
    slots[1] = skill(1200, true)
    view.update(slots, { text: '箭 9', warn: true })
  }
  draw()
  const before = { ...calls }
  for (let i = 0; i < 60; i++) draw()
  expect(calls).toEqual(before)
})

test('道具耗盡、補充與換頁清空時，同步調整數量、圖示與箭數', () => {
  const { view, slots, calls, labels, icons } = harness()
  slots[0] = potion(37)
  view.update(slots, { text: '箭 25', warn: false })
  const count = labels.find(label => label.text === '37')!
  expect(view.ammoReport).toEqual({ text: '箭 25', warn: false })
  const before = { ...calls }
  slots[0] = potion(0)
  view.update(slots, { text: '箭 0', warn: true })
  expect(count.text).toBe('0')
  expect(count.style.color).toBe(hudLayout.hotbar.dimColor)
  expect(icons[0].alpha).toBe(0.35)
  expect(view.ammoReport).toEqual({ text: '箭 0', warn: true })
  expect(calls.texture).toBe(before.texture)
  expect(calls.borders).toBe(before.borders)
  slots[0] = potion(12)
  view.update(slots, null)
  expect(view.ammoReport).toBeNull()
  expect(count.text).toBe('12')
  expect(count.style.color).toBe(textColors.body)
  expect(icons[0].alpha).toBe(1)
  hotbarPages.step(1)
  try {
    view.update(slots, null)
    expect(view.pageReport).toBe('頁 2/2（Tab 換頁）')
    expect(count.text).toBe('')
    expect(icons[0].visible).toBe(false)
    expect(calls.borders).toBeGreaterThan(before.borders)
  } finally {
    hotbarPages.step(-1)
  }
  view.update(slots, null)
  expect(icons[0].visible).toBe(true)
  expect(count.text).toBe('12')
})

test('冷卻遮罩在同一秒內持續縮短，跨秒更新文字，解封與結束時各自清除', () => {
  const { view, slots, labels, icons, shades, calls } = harness()
  function draw(ms: number, blocked: boolean) {
    slots[0] = skill(ms, blocked)
    view.update(slots, null)
  }
  draw(1900, true)
  const blocked = labels.find(label => label.text === '封')!
  expect(icons[0].alpha).toBe(0.35)
  const before = { ...calls }
  const height = shades.height
  draw(1700, true)
  expect(shades.height).toBeLessThan(height)
  expect(shades.height).toBeGreaterThan(0)
  expect(calls.text).toBe(before.text)
  draw(1000, false)
  expect(blocked.text).toBe('')
  expect(icons[0].alpha).toBe(1)
  // 除了快捷鍵 1，還有倒數 1。
  expect(labels.filter(label => label.text === '1')).toHaveLength(2)
  expect(labels.filter(label => label.text === '2')).toHaveLength(1)
  draw(0, false)
  expect(shades.height).toBe(0)
  expect(labels.filter(label => label.text === '1')).toHaveLength(1)
  expect(calls.borders).toBe(before.borders)
})
