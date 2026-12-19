import { profiles } from './impact-profiles'
import { expect, it } from 'vitest'
import { huntKinds } from './hunts'
import { companionKinds } from './companions'
import { forms } from './forms'

it('每種怪、同伴和變身都有指定的受擊材質與出手音色', () => {
  const roster = [...Object.keys(huntKinds), ...Object.keys(companionKinds), ...Object.keys(forms).map(id => 'hunt-' + id)]
  expect(Object.keys(profiles).sort()).toEqual([...new Set(roster)].sort())
  const voices = Object.values(profiles).map(p => p.body + '/' + p.rate)
  expect(new Set(voices).size).toBe(voices.length)
})

it('織網蛛和岔尾蝰近身受擊時有各自的材質和叫聲', () => {
  expect(profiles['web-spinner']).toMatchObject({ body: 'shell', cry: 'chitter' })
  expect(profiles['fork-adder']).toMatchObject({ body: 'hide', cry: 'hiss' })
})
