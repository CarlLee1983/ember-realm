import { expect, it } from 'vitest'
import { enemySpell } from './enemy-spell'

it('依實際技能分辨同一敵人的法術、物理重擊與控制技', () => {
  expect(enemySpell('hellhound', '獄火吐息')).toBe('hellfire')
  expect(enemySpell('forge-colossus', '熔鐵崩震')).toBe('fire')
  expect(enemySpell('forge-colossus', '鐵足踐踏')).toBe('physical')
  expect(enemySpell('ash-priest', '灰燼禱言')).toBe('fire')
  expect(enemySpell('ash-priest', '滯燼詛咒')).toBe('ice')
  expect(enemySpell('storm-manta', '驚雷')).toBe('thunder')
  expect(enemySpell('web-spinner', '蛛網')).toBe('bind')
  expect(enemySpell('marsh-hydra', '九首毒涎')).toBe('venom')
  expect(enemySpell('mirage-witch', '蜃夢')).toBe('lull')
  expect(enemySpell('ink-owl', '鴞鳴')).toBe('hush')
  expect(enemySpell('gale-warlock', '焦風旋斬')).toBe('wind')
  expect(enemySpell('unknown', '陌生招式')).toBeUndefined()
})
