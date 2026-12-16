import { describe, expect, it } from 'vitest'
import type { GameEvent } from '../../core/events'
import { describeEvent } from '../messages'
import { cueFor } from './cues'

const dropped = (rarity: 'common' | 'rare' | 'epic'): GameEvent => ({
  type: 'loot-dropped',
  groundItemId: 1,
  x: 3,
  y: 4,
  loot: { kind: 'item', itemId: 'brood-maul', name: '巢母重錘', rarity, enhancement: 0, quantity: 1 },
})

describe('值得提示的掉落：稀有與史詩的音效與訊息', () => {
  it('稀有掉落播稀有音效，史詩掉落播史詩音效，普通掉落沒有聲音', () => {
    expect(cueFor(dropped('rare'))).toBe('rare-drop')
    expect(cueFor(dropped('epic'))).toBe('epic-drop')
    expect(cueFor(dropped('common'))).toBeNull()
  })

  it('史詩掉落的訊息比稀有更醒目，普通掉落沒有訊息', () => {
    expect(describeEvent(dropped('rare'), () => '')?.text).toBe('【稀有掉寶】巢母重錘掉在地上了！')
    expect(describeEvent(dropped('epic'), () => '')?.text).toBe('★★【史詩掉寶】巢母重錘掉在地上了！★★')
    expect(describeEvent(dropped('common'), () => '')).toBeNull()
  })
})
