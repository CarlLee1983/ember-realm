import { describe, expect, it } from 'vitest'
import { learnStatusLabels, rejectMessages, skillSourceLabels } from './labels'

describe('中文訊息對照表', () => {
  it('核心每個拒絕原因都有訊息（鍵由型別保證齊全），且沒有空白或重複', () => {
    const messages = Object.values(rejectMessages)

    expect(messages.filter(text => text.trim() === '')).toEqual([])
    expect(messages.filter((text, index) => messages.indexOf(text) !== index)).toEqual([])
  })

  it('技能學習的狀態與來源都有文字', () => {
    expect(learnStatusLabels).toEqual({ learnable: '可學', 'level-too-low': '等級不足', 'already-learned': '已學過', 'class-not-allowed': '職業不可用' })
    expect(skillSourceLabels).toEqual({ shop: '商人販售', drop: '怪物掉落' })
  })
})
