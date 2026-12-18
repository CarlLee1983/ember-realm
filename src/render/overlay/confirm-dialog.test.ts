import { afterEach, expect, it, vi } from 'vitest'
import { confirmDialog } from './confirm-dialog'

afterEach(() => { vi.unstubAllGlobals() })

function openDialog() {
  const buttons: Button[] = []
  const root = {querySelector: () => null, append() {}} as unknown as HTMLElement
  class Button extends EventTarget {
    isConnected = true
    setAttribute() {}
    append() {}
    remove() { documentStub.activeElement = documentStub.body }
    focus() { documentStub.activeElement = this }
  }
  const opener = new Button()
  const documentStub = {
    activeElement: opener as object, body: {},
    createElement(tag:string) {
      const element = new Button()
      if (tag === 'button') buttons.push(element)
      return element
    },
  }
  vi.stubGlobal('HTMLElement', Button)
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('document', documentStub)
  const onConfirm = vi.fn()
  confirmDialog(root,{label:'確認強化',text:'確定強化嗎？',onConfirm})
  function press(key:string, shiftKey = false) {
    const event = Object.assign(new Event('keydown',{cancelable:true}),{key,shiftKey})
    window.dispatchEvent(event)
    return event.defaultPrevented
  }
  return {opener, press, onConfirm, cancel:buttons[0], confirm:buttons[1]}
}

it('正反向 Tab 在取消與確認之間循環，Escape 還原焦點並解除攔截', async () => {
  const {opener,press,onConfirm,cancel,confirm} = openDialog()
  expect(document.activeElement).toBe(cancel)
  expect(press('Tab',true)).toBe(true)
  expect(document.activeElement).toBe(confirm)
  expect(press('Tab')).toBe(true)
  expect(document.activeElement).toBe(cancel)
  press('Escape')
  await Promise.resolve()
  expect(document.activeElement).toBe(opener)
  expect(onConfirm).not.toHaveBeenCalled()
  expect(press('Tab')).toBe(false)
})

it.each(['cancel','confirm'] as const)('按下 %s 後恢復開啟者焦點與正常 Tab', async action => {
  const dialog = openDialog()
  dialog[action].dispatchEvent(new Event('click'))
  await Promise.resolve()
  expect(dialog.onConfirm).toHaveBeenCalledTimes(action === 'confirm' ? 1 : 0)
  expect(document.activeElement).toBe(dialog.opener)
  expect(dialog.press('Tab',true)).toBe(false)
})
