import { describe, expect, it } from 'vitest'
import { scaledInterval, speedMultiplier } from './speed'

describe('速度通道：加成相加後夾在範圍內', () => {
  it('沒有加成是 1 倍；加快 +50% 是 1.5 倍', () => {
    expect(speedMultiplier(0)).toBe(1)
    expect(speedMultiplier(50)).toBe(1.5)
  })

  it('加快夾在 +100%、減速夾在 -50%（出手間隔最多變成一半、最多變成兩倍）', () => {
    expect(speedMultiplier(250)).toBe(2)
    expect(speedMultiplier(-90)).toBe(0.5)
    expect(scaledInterval(1000, 250)).toBe(500)
    expect(scaledInterval(1000, -90)).toBe(2000)
  })

  it('間隔四捨五入到毫秒', () => {
    expect(scaledInterval(1000, 50)).toBe(667)
  })
})
