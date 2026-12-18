import { expect, test } from 'vitest'
import { professions } from './book-abilities'
import { previewMotion } from './book-motion'

test('職業圖鑑仍為六職，切換圖集不更動步態與攻擊方式', () => {
  const ids = professions().map(entry => entry.id)
  expect(ids).toEqual(['warden','ashhunter','flamespeaker','smokewalker','bladedancer','lampbearer'])
  for (const id of ids) {
    const alternate = ['ashhunter','bladedancer','lampbearer'].includes(id) ? 'male' : 'female'
    const original = previewMotion('class',id)
    expect(original.atlas).toBe('frames/classes/' + id)
    expect(previewMotion('class',id,alternate)).toEqual({...original, atlas:'frames/classes/' + id + '-' + alternate})
  }
  expect(previewMotion('class','ashhunter','male').flight).toBe('arrow')
  expect(previewMotion('class','flamespeaker','female').flight).toBe('spell')
})
