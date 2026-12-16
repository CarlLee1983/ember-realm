import { afterEach, describe, expect, it } from 'vitest'
import { describeSlot, hotbarPageCount, hotbarPages } from './hotbar-page'

afterEach(() => {
  while (hotbarPages.current() !== 0) hotbarPages.step(1)
})

describe('快捷欄頁面（純畫面狀態）', () => {
  it('兩頁，數字鍵格對到目前頁：第 1 頁是 0 到 7、第 2 頁是 8 到 15，Tab 往後、Shift+Tab 往前，頭尾相接', () => {
    expect(hotbarPageCount).toBe(2)
    expect([hotbarPages.current(), hotbarPages.slotOf(0), hotbarPages.slotOf(7)]).toEqual([0, 0, 7])

    hotbarPages.step(1)
    expect([hotbarPages.current(), hotbarPages.slotOf(0), hotbarPages.slotOf(7)]).toEqual([1, 8, 15])

    hotbarPages.step(1)
    expect(hotbarPages.current()).toBe(0)
    hotbarPages.step(-1)
    expect(hotbarPages.current()).toBe(1)
  })

  it('格號的文字：第一頁寫「第 N 格」，第二頁寫「第 2 頁第 N 格」', () => {
    expect([0, 7, 8, 15].map(describeSlot)).toEqual(['第 1 格', '第 8 格', '第 2 頁第 1 格', '第 2 頁第 8 格'])
  })
})
