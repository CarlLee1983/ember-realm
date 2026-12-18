import { afterEach, expect, it, vi } from 'vitest'
import { onShortcut } from './shortcut'

afterEach(() => vi.unstubAllGlobals())

it('確認框保留 Tab 預設操作、暫停遊戲按鍵，關閉後恢復', () => {
  const target = new EventTarget()
  let confirming = true
  vi.stubGlobal('window', target)
  vi.stubGlobal('Element', class {})
  vi.stubGlobal('document', {
    documentElement: {dataset:{ui:'current'}},
    querySelector: (selector:string) => confirming && selector.includes('.confirm-scrim'),
  })
  const shortcut = vi.fn((_code:string,event:KeyboardEvent) => event.preventDefault())
  onShortcut(shortcut)
  const press = (code:string) => target.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{code}))
  expect(press('Tab')).toBe(true)
  press('Digit3')
  press('KeyI')
  expect(shortcut).not.toHaveBeenCalled()
  confirming = false
  expect(press('Tab')).toBe(false)
})

it('閱讀遊戲圖鑑時，數字鍵不觸發戰鬥，關閉後恢復', () => {
  const target = new EventTarget()
  let open = true
  vi.stubGlobal('window', target)
  vi.stubGlobal('Element', class {})
  vi.stubGlobal('document', {
    documentElement: {dataset: {ui:'b'}},
    querySelector: (selector:string) => open && selector.includes('dialog[open]'),
  })
  const shortcut = vi.fn()
  onShortcut(shortcut)
  const press = () => target.dispatchEvent(Object.assign(new Event('keydown'), {code: 'Digit3'}))
  press()
  expect(shortcut).not.toHaveBeenCalled()
  open = false
  press()
  expect(shortcut).toHaveBeenCalledTimes(1)
})
