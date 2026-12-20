import { expect, it } from 'vitest'
import { gearPower } from './book-power'

it('餘燼長劍逐階列出強化後的武器攻擊，標示安全線', () => {
  expect(gearPower('cinder-blade')).toEqual({
    label: '武器攻擊', safeLevel: 6,
    values: [10, 11, 12, 13, 14, 15, 16, 20, 26, 35, 50],
  })
})

it('法杖增加魔法傷害，燈杖與弓增加武器攻擊，防具逐階增加防禦', () => {
  expect(gearPower('ember-staff')).toMatchObject({ label: '魔法傷害', values: expect.arrayContaining([3, 43]) })
  expect(gearPower('ash-lampstaff')).toMatchObject({ label: '武器攻擊', values: expect.arrayContaining([2, 42]) })
  expect(gearPower('ash-bow')).toMatchObject({ label: '武器攻擊', values: expect.arrayContaining([4, 44]) })
  expect(gearPower('ash-cloak')).toEqual({
    label: '防禦', safeLevel: 4, values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  })
})

it('不可強化的戒指、卷軸與金幣不顯示強化值', () => {
  for (const id of ['hearth-ring', 'armor-enhance-scroll', 'gold']) expect(gearPower(id)).toBeNull()
})
