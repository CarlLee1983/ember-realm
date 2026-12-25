import { expect, it } from 'vitest'
import { bowRelease, meleeContact, poseTime, SceneClock } from './frame-clock'

it('一般玩家近戰約七成攻擊間隔用於完整起落，快武器和攻速沿核心倍率縮短', () => {
  expect(meleeContact(1000, 100)).toBe(320)
  expect(meleeContact(800, 100)).toBe(256)
  expect(meleeContact(1000, 185)).toBe(173)
  expect(meleeContact(850, 200)).toBe(160)
  expect(meleeContact(1000, 50)).toBe(320)
  expect(poseTime(320, 320)).toBe(160)
  expect(poseTime(720, 320)).toBe(360)
})

it('慢弓多拉一會，攻速快時縮回基準，不拖慢連射', () => {
  expect(bowRelease(1000, 100)).toBe(220)
  expect(bowRelease(1170, 100)).toBe(220)
  expect(bowRelease(1000, 125)).toBe(176)
  expect(bowRelease(1000, 185)).toBe(145)
})

it('多出的拉弓時間只停在滿弓，舉弓和放箭後的收勢不變慢', () => {
  expect([0, 60, 104].map(ms => poseTime(ms, 220, 'arrow'))).toEqual([0, 60, 104])
  expect([105, 150, 180].map(ms => poseTime(ms, 220, 'arrow'))).toEqual([105, 105, 105])
  expect([220, 296, 344].map(ms => poseTime(ms, 220, 'arrow'))).toEqual([145, 221, 269])
  expect([60, 145, 300].map(ms => poseTime(ms, 145, 'arrow'))).toEqual([60, 145, 300])
})

it('場景時鐘保留次毫秒的餘量，暫停期間不推進，解除後接續累積', () => {
  const clock = new SceneClock()
  expect(clock.advance(16.75)).toBe(16)
  expect(clock.advance(0)).toBe(16)
  expect(clock.advance(16.75)).toBe(33)
  expect(clock.advance(16.75)).toBe(50)
  expect(clock.advance(16.75)).toBe(67)
})
