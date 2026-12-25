import { expect, test } from 'vitest'
import { EnterVeil } from './enter-veil'

function stage() {
  const cover = { visible: true, setOrigin: () => cover, setScrollFactor: () => cover, setDepth: () => cover, setVisible: (visible: boolean) => (cover.visible = visible, cover) }
  let entered = 0
  return { veil: new EnterVeil({ add: { rectangle: () => cover } } as never, () => entered++), entered: () => entered }
}

test('還在載入就蓋著，載完才揭開並回報進場', () => {
  const { veil, entered } = stage()
  veil.update(true)
  expect(veil.shown).toBe(true)
  expect(entered()).toBe(0)
  veil.update(false)
  expect(veil.shown).toBe(false)
  expect(entered()).toBe(1)
})

test('換地點再蓋上，揭開時不重複回報進場', () => {
  const { veil, entered } = stage()
  veil.update(false)
  veil.drop()
  veil.update(true)
  expect(veil.shown).toBe(true)
  veil.update(false)
  expect(veil.shown).toBe(false)
  expect(entered()).toBe(1)
})

test('蓋上之後才開始載入的圖塊不會蓋住走動中的畫面', () => {
  const { veil } = stage()
  veil.update(false)
  veil.update(true)
  expect(veil.shown).toBe(false)
})
