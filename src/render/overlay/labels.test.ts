import { describe, expect, it } from 'vitest'
import { bonusLabels, enhanceClassLabels, learnStatusLabels, rejectMessages, skillSourceLabels } from './labels'

describe('中文訊息對照表', () => {
  it('核心每個拒絕原因都有訊息（鍵由型別保證齊全），且沒有空白或重複', () => {
    const messages = Object.values(rejectMessages)

    expect(messages.filter(text => text.trim() === '')).toEqual([])
    expect(messages.filter((text, index) => messages.indexOf(text) !== index)).toEqual([])
  })

  it('強化類別與裝備加成鍵都有名稱：武器攻擊與命中是只給武器用的加成，其餘沿用衍生數值的名稱', () => {
    expect(enhanceClassLabels).toEqual({ weapon: '武器', armor: '防具' })
    expect(bonusLabels).toMatchObject({ weaponAttack: '武器攻擊', weaponHit: '武器命中', defense: '防禦', magicDamage: '魔法傷害' })
  })

  it('技能學習的狀態與來源都有文字', () => {
    expect(learnStatusLabels).toEqual({ learnable: '可學', 'level-too-low': '等級不足', 'already-learned': '已學過', 'class-not-allowed': '職業不可用' })
    expect(skillSourceLabels).toEqual({ shop: '商人販售', drop: '怪物掉落', quest: '任務獎勵' })
  })
})
