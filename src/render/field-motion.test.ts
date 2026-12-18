import { expect, it, vi } from 'vitest'
import { fullFrameIndex } from './full-frames'

it('減少動態預設定格，本次遊戲可即時恢復步伐和出手，再切回系統設定', async () => {
  const media = { matches: true }
  vi.stubGlobal('window', { matchMedia: () => media })
  try {
    const { reducedFieldMotion, setFullFieldMotion } = await import('./field-motion')
    const poses = () => [undefined, 60].map(time => fullFrameIndex('warden', 1, time, 'melee', reducedFieldMotion()))
    expect(poses()).toEqual([8, 13])
    setFullFieldMotion(true)
    expect(poses()).toEqual([4, 10])
    expect(media.matches).toBe(true)
    setFullFieldMotion(false)
    expect(poses()).toEqual([8, 13])
    media.matches = false
    expect(poses()).toEqual([4, 10])
  } finally {
    vi.unstubAllGlobals()
  }
})
