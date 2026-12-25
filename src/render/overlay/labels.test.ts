import { describe, expect, it } from 'vitest'
import { harmfulStatuses } from '../../data/status'
import { bonusLabels, crossedWarning, enhanceClassLabels, learnStatusLabels, rejectMessages, skillSourceLabels, statusGlyphs, statusHints, statusLabels } from './labels'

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

  it('每種狀態都有名稱、不重複的圖示暫代字與說明（鍵由型別保證齊全），涵蓋全部有害狀態與護盾、隱身、形態、連擊', () => {
    const kinds = Object.keys(statusLabels).sort()

    expect(kinds).toEqual([...harmfulStatuses, 'shield', 'stealth', 'form', 'combo'].sort())
    expect(Object.keys(statusGlyphs).sort()).toEqual(kinds)
    expect(Object.keys(statusHints).sort()).toEqual(kinds)
    const glyphs = Object.values(statusGlyphs)
    expect(glyphs.filter(text => [...text].length !== 1)).toEqual([])
    expect(new Set(glyphs).size).toBe(glyphs.length)
    expect(Object.values(statusHints).filter(text => text.trim() === '')).toEqual([])
  })
})

it('引路越級提示列出每一個練功區的名稱與等級段', () => {
  const zones = [{ name: '鏽蝕荒原', levels: { from: 15, to: 21 } }, { name: '灰沼', levels: { from: 27, to: 34 } }]

  expect(crossedWarning(zones)).toBe('這條路會經過等級比你高的地區：鏽蝕荒原（Lv.15–21）、灰沼（Lv.27–34）。確定要走，請按「仍要出發」。')
})
