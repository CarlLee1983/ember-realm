import { expect, it, vi } from 'vitest'
import { classicAction, keyLabels, readLayout, saveLayout } from './classic-keys'

const numbers = '1234567890'.split('').map(n => 'Digit'+n).concat('Minus', 'Equal')
const functions = ['F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','F11','F12']

it('功能鍵保留數字別名，數字列逐鍵對應且放行功能鍵', () => {
  expect(functions.map(code => classicAction('function', {code}))).toEqual(functions)
  expect(numbers.map(code => classicAction('function', {code}))).toEqual([...functions.slice(4),undefined,undefined,undefined,undefined])
  expect(classicAction('function', {code:'Digit1', ctrlKey:true})).toBe('F5')
  expect(classicAction('function', {code:'F1', ctrlKey:true})).toBeUndefined()
  expect(numbers.map(code => classicAction('order', {code}))).toEqual(functions)
  expect(numbers.map(code => classicAction('slots', {code}))).toEqual([...functions.slice(4), ...functions.slice(0,4)])
  for (const mode of ['order','slots'] as const) {
    for (const code of functions) expect(classicAction(mode, {code})).toBeUndefined()
    expect(classicAction(mode, {code:'Equal',shiftKey:true})).toBe(mode==='order'?'F12':'F4')
    for (const code of numbers) {
      expect(classicAction(mode, {code, ctrlKey:true})).toBeUndefined()
      if (code!=='Equal') expect(classicAction(mode, {code, shiftKey:true})).toBeUndefined()
    }
    expect(classicAction(mode, {code:'Numpad1'})).toBeUndefined()
  }
})

it('只在玩家選擇後保存快捷鍵配置，未知值和存取失敗不影響遊戲', () => {
  const data = new Map<string,string>()
  vi.stubGlobal('localStorage', { getItem: data.get.bind(data), setItem: data.set.bind(data) })
  try {
    expect(readLayout()).toBe('function')
    expect(data.size).toBe(0)
    expect(saveLayout('order')).toBe(true)
    expect(Array.from(data)).toEqual([['ember-realm:bindings:v1','order']])
    expect(readLayout()).toBe('order')
    data.set('ember-realm:bindings:v1','constructor')
    expect(readLayout()).toBe('function')
    vi.stubGlobal('localStorage', undefined)
    expect(saveLayout('slots')).toBe(false)
    expect(keyLabels()).toEqual(['9','0','-','+','1','2','3','4','5','6','7','8'])
    expect(readLayout()).toBe('function')
  } finally {
    vi.unstubAllGlobals()
  }
})
