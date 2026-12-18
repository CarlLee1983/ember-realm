import { expect, it } from 'vitest'
import { describeEvent } from './messages'
import { rejectMessages } from './overlay/labels'

it('製作成交訊息列出成品與工錢，材料保留會提示如何解除', () => {
  const message = describeEvent({
    type: 'transaction', action: 'craft', itemId: 'veil-fang', name: '蛾翼短刃', enhancement: 0,
    rarity: 'rare', quantity: 1, gold: 20,
  }, () => '')
  expect(message?.text).toBe('你付了 20 金幣工錢，製成 蛾翼短刃')
  expect(rejectMessages['material-reserved']).toContain('取消配方追蹤')
})
