import { describe, expect, it } from 'vitest'
import { cameraScroll, viewSize } from './view-density'

describe('畫布取樣密度與遊戲視野分開計算', () => {
  it('一般桌面也以兩倍取樣，原版保留整數縮放，經典圖格填滿寬度', () => {
    expect(viewSize(1440, 847, 1, false)).toEqual({ cssWidth: 960, cssHeight: 540, width: 1920, height: 1080 })
    expect(viewSize(1440, 847, 1, true)).toEqual({ cssWidth: 1440, cssHeight: 810, width: 1920, height: 1080 })
  })

  it('最接近實體像素，超大螢幕限制在 4K，保留 CSS 視野', () => {
    expect(viewSize(1366, 800, 1.5, true)).toEqual({ cssWidth: 1366, cssHeight: 768.375, width: 2049, height: 1153 })
    expect(viewSize(2560, 1440, 2, true)).toEqual({ cssWidth: 2560, cssHeight: 1440, width: 3840, height: 2160 })
  })
})

describe('相機跟隨腳點', () => {
  const bounds = { left: -800, top: -120, width: 2304, height: 1260 }

  it('移動時依每軸實體像素對齊，整數腳點保持原位置', () => {
    expect(cameraScroll({ x: 64, y: 320 }, bounds, 3, 3)).toEqual({ x: -416, y: 98 })
    expect(cameraScroll({ x: 64.28, y: 320.28 }, bounds, 2.5, 3)).toEqual({ x: -415.6, y: 295 / 3 })
  })

  it('四邊依新地圖範圍限界，不受倍率影響，地圖較小時固定在左上', () => {
    expect(cameraScroll({ x: -760, y: 20 }, bounds, 2.75, 2.75)).toEqual({ x: -800, y: -120 })
    expect(cameraScroll({ x: 1440, y: 1100 }, bounds, 3, 3)).toEqual({ x: 544, y: 600 })
    const small = { left: -8, top: -12, width: 720, height: 480 }
    expect(cameraScroll({ x: 600, y: 400 }, small, 4, 4)).toEqual({ x: -8, y: -12 })
  })
})
