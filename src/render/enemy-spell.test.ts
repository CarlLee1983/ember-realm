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

it('鹽風灘的鉗擊、燈火與浪圈分別呈現纏足、火光和風浪', () => {
  expect(enemySpell('wick-crab', '纏足鉗')).toBe('bind')
  expect(enemySpell('lantern-ray', '浮燈閃')).toBe('fire')
  expect(enemySpell('shell-king', '寄殼浪圈')).toBe('wind')
})

it('船塢的油罐與鎖鏈、水道的減速與水流使用各自的戰鬥特效', () => {
  expect(enemySpell('pitch-burner', '火油罐')).toBe('fire')
  expect(enemySpell('severed-captain', '斷錨鎖鏈')).toBe('bind')
  expect(enemySpell('whistle-conch', '銅哨低鳴')).toBe('ice')
  expect(enemySpell('tide-caller', '逆潮箭')).toBe('ice')
  expect(enemySpell('valve-colossus', '閘心噴流')).toBe('wind')
})

it('塔區分辨鏡翅折光、近身斬擊、聚光射擊與範圍熄光', () => {
  expect(enemySpell('mirror-moth', '鏡翅折光')).toBe('arcane')
  expect(enemySpell('backlit-guard', '逆光斬')).toBe('physical')
  expect(enemySpell('flameless-keeper', '無焰光束')).toBe('thunder')
  expect(enemySpell('last-watchman', '熄光')).toBe('hush')
})
