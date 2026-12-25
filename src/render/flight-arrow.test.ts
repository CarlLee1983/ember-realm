import { expect, it } from 'vitest'
import { arrowTrailStage } from './flight-arrow'

it('尾跡只在箭飛離射手夠遠後伸長', () => {
  // 箭尾在中心後方 8 像素，尾跡半長 13、全長 26。
  expect([0, 20, 21, 33, 34, 300].map(arrowTrailStage)).toEqual([0, 0, 1, 1, 2, 2])
})
