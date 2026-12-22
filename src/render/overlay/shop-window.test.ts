import { afterEach, expect, it, vi } from 'vitest'
import type { Game } from '../../core/game'
import type { InventorySnapshot } from '../../core/inventory'
import { instanceInfo } from '../../core/enhancement'
import { classes } from '../../data/classes'
import { enhancementData } from '../../data/enhancement'
import { equipmentSlots } from '../../data/equipment'
import { forms, formRules } from '../../data/forms'
import { items } from '../../data/items'
import { createForgeShop } from './forge-trade'

afterEach(() => { vi.unstubAllGlobals() })

// Keep the current frame mounted until render() so consecutive clicks reach the same view.
function shop(shells = 1, trackedRecipeId?: string, gold = 0) {
  const elements: ElementStub[] = []
  const buttons: ElementStub[] = []
  let focused: ElementStub | undefined
  let dialog: unknown
  let prompt = ''
  class ElementStub {
    parent?: ElementStub
    constructor(readonly tag: string) { elements.push(this) }
    oninput?: (event: object) => void
    value = ''
    content: unknown[] = []
    text(): string { return this.content.map(child => child instanceof ElementStub ? child.text() : child).join('') }
    get isConnected(): boolean { return this.tag === 'root' || !!this.parent?.isConnected }
    attrs = new Map<string,string>()
    onclick?: (event: {detail:number}) => void
    disabled = false
    dataset: Record<string,string> = {}
    classList = { toggle() {}, add() {} }
    focus() {
      if (!this.disabled) focused = this
    }
    getBoundingClientRect() { return {top:0,bottom:20} }
    style = {}
    scrollTop = 0
    scrollIntoView() {}
    after(next: ElementStub) { next.parent = this.parent }
    contains(element?: ElementStub): boolean {
      return !!element && (element === this || this.contains(element.parent))
    }
    setAttribute(key: string, value: string) {
      this.attrs.set(key,value)
      if (key === 'data-control') this.dataset.control = value
    }
    getAttribute(key: string) { return this.attrs.get(key) }
    addEventListener(event: string, fn: (event: {detail:number}) => void) {
      if (event !== 'click') return
      this.onclick = fn
      buttons.push(this)
    }
    append(...children: unknown[]) {
      this.content.push(...children)
      for (const child of children) if (child instanceof ElementStub) {
        child.parent = this
        if (child.attrs.get('class') === 'scrim confirm-scrim') dialog = child
      }
      if (this.tag === 'p') prompt = String(children[0])
    }
    replaceChildren(...children: unknown[]) {
      this.content = []
      this.append(...children)
    }
    remove() { this.parent = undefined; if (this === dialog) dialog = undefined }
    replaceWith(next: ElementStub) { next.parent = this.parent; this.remove() }
    querySelector(selector: string) {
      if (selector === '.confirm-scrim') return dialog
      const key = selector.match(/^\[data-control="(.+)"\]$/)?.[1]
      return key && elements.find(el => this.contains(el) && (el.dataset.control ?? el.getAttribute('data-control')) === key)
    }
  }
  const createElement = (tag: string) => new ElementStub(tag)
  vi.stubGlobal('document', {createElement, get activeElement() { return focused }})
  vi.stubGlobal('HTMLInputElement', class {})
  vi.stubGlobal('InputEvent', class {})
  vi.stubGlobal('CSS', {escape:(key:string) => key})
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('MutationObserver', class { observe() {} })
  const root = createElement('root') as unknown as HTMLElement
  const dispatch = vi.fn(() => ({ok:true}))
  const enhancementRules = {items, slots:equipmentSlots, enhancement:enhancementData}
  const pack = ['ash-shell','iron-helm'].map((id, enhancement) => ({
    item: instanceInfo(enhancementRules,{itemId:id,enhancement})!, quantity:id === 'ash-shell' ? shells : 1, learn:null, remainingMs:null, statsIfEquipped:null,
  }))
  const inventory = {pack,gold,weight:4 + shells} as unknown as InventorySnapshot
  const npcs = ['merchant','other'].map(id => ({id, inReach:true, stock:[], sellFactor:1}))
  const tracking = {trackedRecipeId}
  const character = {level:10, hp:100, essenceUsed:0, essenceLimit:5}
  const game = {dispatch, forms, formRules, classes, equipmentSlots, enhancementRules,
    snapshot: () => ({...tracking, character, inventory, npcs, storageInfo:{}})} as unknown as Game
  let frame: () => void
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => { frame = fn; return 1 })
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.stubGlobal('queueMicrotask', () => {})
  const render = () => frame()
  const openPack = vi.fn()
  const view = createForgeShop(root, game, openPack)
  // 兩種道具都在賣單裡時，數量鈕取甲殼那一列。
  const button = (label: string) => buttons.find(element => element.isConnected &&
    element.getAttribute('aria-label') === label && (!label.endsWith('數量') ||
      element.parent?.parent?.getAttribute('aria-label') === '灰燼甲殼 賣出數量'))
  const click = (label: string, detail = 0) => {
    const target = button(label)!
    if (detail === 1) target.focus()
    if (!target.disabled) target.onclick!({detail})
  }
  view.open('merchant')
  click('賣出')
  render()
  const [shell, helm] = pack.map(entry => entry.item)
  if (!trackedRecipeId) view.sale()!.add(shell)
  const type = (value: string) => {
    const field = elements.find(e => e.isConnected && e.getAttribute('aria-label') === '灰燼甲殼 數量')!
    field.value = value
    field.oninput!({})
  }
  const text = () => elements.filter(e => e.isConnected && e.parent?.tag === 'root').map(e => e.text()).join('')
  return {shell, helm, type, text, openPack, tracking, pack, npcs, button, view, click, dispatch, render, prompt: () => prompt}
}

it('切到賣出頁會打開背包，離開賣出頁後背包格子不再改動賣單', () => {
  const {openPack,view,click} = shop()
  expect(openPack).toHaveBeenCalledTimes(1)
  expect(view.sale()).toBeDefined()
  click('購買')
  expect(view.sale()).toBeUndefined()
  click('賣出')
  view.close()
  expect(view.sale()).toBeUndefined()
})

it('堆疊道具一次放入整疊，同一幀再點就移出，過程不成交', () => {
  const {shell,view,dispatch,text} = shop(5)
  expect(view.sale()!.count(shell)).toBe(5)
  expect(text()).toContain('已選 1 種／5 件')
  view.sale()!.remove(shell)
  expect(view.sale()!.count(shell)).toBe(0)
  expect(text()).toContain('放進這張賣單')
  expect(dispatch).not.toHaveBeenCalled()
})

it('同階裝備逐件加入，不超過持有數量，也能逐件移出', () => {
  const {helm,pack,view,render} = shop()
  pack.push({...pack[1]})
  render()
  for (let i = 0; i < 3; i++) view.sale()!.add(helm)
  expect(view.sale()!.count(helm)).toBe(2)
  view.sale()!.remove(helm)
  expect(view.sale()!.count(helm)).toBe(1)
})

it('強化裝備確認過才送出包含該裝備的賣單', () => {
  const {helm,view,click,dispatch,prompt} = shop()
  view.sale()!.add(helm)
  click('賣出所選道具')
  expect(dispatch).not.toHaveBeenCalled()
  expect(prompt()).toContain('+1 鐵頂盔 ×1')
  click('確認賣出')
  expect(dispatch).toHaveBeenCalledWith({type:'sell-batch',npcId:'merchant',lines:[
    {itemId:'ash-shell',enhancement:0,quantity:1,unitPrice:1},
    {itemId:'iron-helm',enhancement:1,quantity:1,unitPrice:55},
  ]})
})

it('確認框開著時背包點擊不改賣單', () => {
  const {helm,shell,view,click,dispatch} = shop()
  view.sale()!.add(helm)
  click('賣出所選道具')
  view.sale()!.remove(shell)
  expect(view.sale()!.count(shell)).toBe(1)
  click('確認賣出')
  expect(dispatch).toHaveBeenCalledTimes(1)
})

it('確認期間調整數量，必須重新確認', () => {
  const {helm,view,click,dispatch} = shop(2)
  view.sale()!.add(helm)
  click('賣出所選道具')
  click('減少數量')
  click('確認賣出')
  expect(dispatch).not.toHaveBeenCalled()
})

it.each(['關閉', 'merchant', 'other'])('關店或重開商店後舊確認不得送單（%s）', target => {
  const {helm,shell,view,click,dispatch} = shop()
  view.sale()!.add(helm)
  click('賣出所選道具')
  view.close()
  if (target !== '關閉') {
    view.open(target)
    click('賣出')
    view.sale()!.add(shell)
    view.sale()!.add(helm)
  }
  click('確認賣出')
  expect(dispatch).not.toHaveBeenCalled()
})

it('確認期間其他道具消失，重新核對後仍賣出原本那張賣單', () => {
  const {helm,view,click,pack,render,dispatch} = shop(1, 'veil-fang')
  view.sale()!.add(helm)
  click('賣出+1 鐵頂盔')
  pack.shift()
  render()
  click('確認賣出')
  expect(dispatch).toHaveBeenCalledWith({type:'sell-batch',npcId:'merchant',lines:[
    {itemId:'iron-helm',enhancement:1,quantity:1,unitPrice:55},
  ]})
})

it('全選雜物與點選整疊都只放入超過追蹤需求的兩份甲殼', () => {
  const {shell,view,click,dispatch} = shop(5,'veil-fang')
  view.sale()!.add(shell)
  expect(view.sale()!.count(shell)).toBe(2)
  click('清空')
  expect(view.sale()!.count(shell)).toBe(0)
  click('全選可售雜物')
  click('賣出灰燼甲殼')
  expect(dispatch).toHaveBeenCalledWith({type:'sell-batch',npcId:'merchant',lines:[
    {itemId:'ash-shell',enhancement:0,quantity:2,unitPrice:1},
  ]})
})

it('強化確認期間才開始追蹤，不會送出將動用保留份的舊賣單', () => {
  const {helm,view,click,render,dispatch,tracking} = shop(3)
  view.sale()!.add(helm)
  click('賣出所選道具')
  tracking.trackedRecipeId = 'veil-fang'
  render()
  click('確認賣出')
  expect(dispatch).not.toHaveBeenCalled()
})

it('追蹤後舊單超過可售量會停用結帳，調整到可售上限即可送單', () => {
  const {click,render,button,dispatch,tracking} = shop(5)
  tracking.trackedRecipeId = 'veil-fang'
  render()
  expect(button('賣出灰燼甲殼')?.disabled).toBe(true)
  click('選取全部數量')
  click('賣出灰燼甲殼')
  expect(dispatch).toHaveBeenCalledWith({type:'sell-batch',npcId:'merchant',lines:[
    {itemId:'ash-shell',enhancement:0,quantity:2,unitPrice:1},
  ]})
})

it('材料全數保留時說明原因，舊單仍可移出那一列再出售其他道具', () => {
  const {shell,helm,view,click,render,tracking,button,dispatch} = shop(2)
  view.sale()!.add(helm)
  tracking.trackedRecipeId = 'veil-fang'
  render()
  expect(view.sale()!.offer(shell).blocked).toBe('製作材料已保留，取消追蹤配方即可出售')
  expect(button('全選可售雜物')?.disabled).toBe(true)
  expect(button('賣出所選道具')?.disabled).toBe(true)
  click('移出灰燼甲殼')
  click('賣出+1 鐵頂盔')
  click('確認賣出')
  expect(dispatch).toHaveBeenCalledWith({type:'sell-batch',npcId:'merchant',lines:[
    {itemId:'iron-helm',enhancement:1,quantity:1,unitPrice:55},
  ]})
})

it.each([['quest','任務道具不能賣'], ['bound','綁定道具不能賣'], ['timed','限時道具不能賣'], ['zero','商人不收這件道具']])('受保護的道具放不進賣單（%s）', (kind, reason) => {
  const {shell,view,pack,render,click} = shop()
  click('清空')
  if (kind === 'timed') Object.assign(pack[0], {remainingMs:900})
  else Object.assign(pack[0].item, kind === 'zero' ? {price:0} : {[kind]:true})
  render()
  expect(view.sale()!.offer(shell).blocked).toBe(reason)
  view.sale()!.add(shell)
  expect(view.sale()!.count(shell)).toBe(0)
})

it('數量可增減到 1 與可售上限，無效輸入不能結帳', () => {
  const {button,click,type,view,shell} = shop(3)
  expect(button('增加數量')?.disabled).toBe(true)
  click('減少數量')
  click('減少數量')
  expect(view.sale()!.count(shell)).toBe(1)
  expect(button('減少數量')?.disabled).toBe(true)
  for (const value of ['', '0', '-1', '1.5', '1e2', '4']) {
    type(value)
    expect(button('賣出灰燼甲殼')?.disabled).toBe(true)
  }
  type('2')
  expect(button('賣出灰燼甲殼')?.disabled).toBe(false)
})

it('超過金幣上限時停用結帳，調低數量即可賣', () => {
  const {button,click,dispatch} = shop(2,undefined,1_999_999_999)
  expect(button('賣出灰燼甲殼')?.disabled).toBe(true)
  click('減少數量')
  click('賣出灰燼甲殼')
  expect(dispatch).toHaveBeenCalledWith({type:'sell-batch',npcId:'merchant',lines:[
    {itemId:'ash-shell',enhancement:0,quantity:1,unitPrice:1},
  ]})
})

it('移出再加入之後，舊的數量按鈕不能改動新賣單', () => {
  const {shell,view,button} = shop(4)
  const old = button('減少數量')!
  view.sale()!.remove(shell)
  view.sale()!.add(shell)
  old.onclick!({detail:0})
  expect(view.sale()!.count(shell)).toBe(4)
})
