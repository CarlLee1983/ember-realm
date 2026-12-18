import { expect, it } from 'vitest'
import { meleeContact, poseTime, SceneClock } from './frame-clock'

it('一般玩家近戰約七成攻擊間隔用於完整起落，快武器和攻速沿核心倍率縮短', () => {
  expect(meleeContact(1000, 100)).toBe(320)
  expect(meleeContact(800, 100)).toBe(256)
  expect(meleeContact(1000, 185)).toBe(173)
  expect(meleeContact(850, 200)).toBe(160)
  expect(meleeContact(1000, 50)).toBe(320)
  expect(poseTime(320, 320)).toBe(160)
  expect(poseTime(720, 320)).toBe(360)
  expect(poseTime(145, 145)).toBe(145)
})

it('場景時鐘保留次毫秒的餘量，暫停期間不推進，解除後接續累積', () => {
  const clock = new SceneClock()
  expect(clock.advance(16.75)).toBe(16)
  expect(clock.advance(0)).toBe(16)
  expect(clock.advance(16.75)).toBe(33)
  expect(clock.advance(16.75)).toBe(50)
  expect(clock.advance(16.75)).toBe(67)
})
