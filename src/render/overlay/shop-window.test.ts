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
    onpointerenter?: () => void
    onfocusin?: () => void
    oninput?: () => void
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
      if (event === 'focusin') this.onfocusin = () => fn({detail:0})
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
  const character = {level:10, hp:100, essenceUsed:0, essenceLimit:5, derived:{defense:10,attackSpeed:100,moveSpeed:100}}
  const game = {dispatch, forms, formRules, classes, equipmentSlots, enhancementRules,
    previewEquipment: () => ({slot:'head',index:0,current:null,stats:{...character.derived,defense:12}}),
    snapshot: () => ({...tracking, character, inventory, npcs, storageInfo:{}})} as unknown as Game
  let frame: () => void
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => { frame = fn; return 1 })
  vi.stubGlobal('cancelAnimationFrame', () => {})
  let restoreFocus: () => void
  vi.stubGlobal('queueMicrotask', (fn: () => void) => { restoreFocus = fn })
  const render = () => frame()
  const view = createForgeShop(root, game)
  // All rows have steppers. These quantity checks exercise the shell stack.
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
  if (!trackedRecipeId) {
    click('選擇灰燼甲殼')
    render()
  }
  const preview = () => elements.find(e => e.isConnected && e.getAttribute('data-testid') === 'sale-preview')?.text()
  const search = (query: string) => {
    const input = elements.find(e => e.isConnected && e.getAttribute('aria-label') === '搜尋背包')!
    input.focus()
    input.value = query
    input.oninput!()
  }
  function replaceFirst(itemId: string) {
    pack[0].item = instanceInfo(enhancementRules,{itemId,enhancement:0})!
    render()
  }
  const restoredFocus = () => {
    restoreFocus()
    return focused?.isConnected ? focused.getAttribute('aria-label') : undefined
  }
  return {restoredFocus, replaceFirst, search, character, preview, tracking, pack, npcs, button, view, click, dispatch, render, prompt: () => prompt}
}

it('同一幀新增強化裝備再結帳，確認過才送出包含該裝備的賣單', () => {
  const {click,dispatch,prompt,render} = shop()
  click('選擇+1 鐵頂盔')
  click('賣出所選道具')
  expect(dispatch).not.toHaveBeenCalled()
  render()
  expect(prompt()).toContain('+1 鐵頂盔 ×1')
  click('確認賣出')
  expect(dispatch).toHaveBeenCalledWith({type:'sell-batch',npcId:'merchant',lines:[
    {itemId:'ash-shell',enhancement:0,quantity:1,unitPrice:1},
    {itemId:'iron-helm',enhancement:1,quantity:1,unitPrice:55},
  ]})
})

it('確認框開啟後改單，舊確認失效並保留新賣單供重新結帳', () => {
  const {click,dispatch,render} = shop()
  click('選擇+1 鐵頂盔')
  render()
  click('賣出所選道具')
  click('選擇灰燼甲殼')
  click('確認賣出')
  expect(dispatch).not.toHaveBeenCalled()
  render()
  click('賣出+1 鐵頂盔')
  click('確認賣出')
  expect(dispatch).toHaveBeenCalledWith({type:'sell-batch',npcId:'merchant',lines:[
    {itemId:'iron-helm',enhancement:1,quantity:1,unitPrice:55},
  ]})
})

it('確認期間只調整數量，賣單種類相同也必須重新確認', () => {
  const {click,dispatch,render} = shop(2)
  click('選擇+1 鐵頂盔')
  render()
  click('賣出所選道具')
  click('選取全部數量')
  click('確認賣出')
  expect(dispatch).not.toHaveBeenCalled()
})

it.each(['關閉', 'merchant', 'other'])('關店或重開商店後舊確認不得送單（%s）', target => {
  const {click,dispatch,render,view} = shop()
  click('選擇+1 鐵頂盔')
  click('賣出所選道具')
  render()
  view.close()
  if (target !== '關閉') {
    view.open(target)
    click('賣出')
    render()
    click('選擇灰燼甲殼')
    click('選擇+1 鐵頂盔')
    render()
  }
  click('確認賣出')
  expect(dispatch).not.toHaveBeenCalled()
})

it('全選可售雜物只賣出超過追蹤需求的兩份甲殼', () => {
  const {click,render,dispatch} = shop(5,'veil-fang')
  click('全選可售雜物')
  render()
  click('賣出灰燼甲殼')
  expect(dispatch).toHaveBeenCalledWith({type:'sell-batch',npcId:'merchant',lines:[
    {itemId:'ash-shell',enhancement:0,quantity:2,unitPrice:1},
  ]})
})

it('強化確認期間才開始追蹤，不會送出將動用保留份的舊賣單', () => {
  const {click,render,dispatch,tracking} = shop(3)
  click('選擇+1 鐵頂盔')
  click('賣出所選道具')
  render()
  tracking.trackedRecipeId = 'veil-fang'
  click('確認賣出')
  expect(dispatch).not.toHaveBeenCalled()
})

it('追蹤後舊單超過可售量會停用結帳，調整到可售上限即可送單', () => {
  const {click,render,button,dispatch,tracking} = shop(5)
  click('全選可售雜物')
  tracking.trackedRecipeId = 'veil-fang'
  render()
  expect(button('賣出灰燼甲殼')?.disabled).toBe(true)
  click('選取全部數量')
  click('賣出灰燼甲殼')
  expect(dispatch).toHaveBeenCalledWith({type:'sell-batch',npcId:'merchant',lines:[
    {itemId:'ash-shell',enhancement:0,quantity:2,unitPrice:1},
  ]})
})

it('材料不足時全部保留，取消追蹤即可全選賣出', () => {
  const {click,render,button,dispatch,tracking} = shop(2,'veil-fang')
  expect(button('選擇灰燼甲殼，保留 2／可售 0，取消追蹤配方即可解除保留')?.disabled).toBe(true)
  expect(button('全選可售雜物')?.disabled).toBe(true)
  tracking.trackedRecipeId = undefined
  render()
  click('全選可售雜物')
  render()
  click('賣出灰燼甲殼')
  expect(dispatch).toHaveBeenCalledWith({type:'sell-batch',npcId:'merchant',lines:[
    {itemId:'ash-shell',enhancement:0,quantity:2,unitPrice:1},
  ]})
})

it('舊單的甲殼已全數保留時，可在賣單明細移除再出售其他道具', () => {
  const {click,render,tracking,button,dispatch} = shop(2)
  click('選擇+1 鐵頂盔')
  tracking.trackedRecipeId = 'veil-fang'
  render()
  expect(button('賣出所選道具')?.disabled).toBe(true)
  expect(button('移除灰燼甲殼')).toBeDefined()
  click('移除灰燼甲殼')
  render()
  click('賣出+1 鐵頂盔')
  click('確認賣出')
  expect(dispatch).toHaveBeenCalledWith({type:'sell-batch',npcId:'merchant',lines:[
    {itemId:'iron-helm',enhancement:1,quantity:1,unitPrice:55},
  ]})
})

it('同一幀快速重擊只會成交一次，舊按鈕和鍵盤都不會觸發快賣', () => {
  const {button,click,dispatch,render} = shop(4)
  const label = '選擇灰燼甲殼'
  const old = button(label)!
  for (const detail of [1,2,3,4,1,2]) click(label,detail)
  render()
  old.onclick!({detail:1})
  old.onclick!({detail:2})
  click(label)
  click(label)
  expect(dispatch).toHaveBeenCalledTimes(1)
})

it.each(['數量','價格','距離','追蹤','頁籤','捲動','不同列'])('兩擊之間變更%s，不得成交', kind => {
  const {click,dispatch,pack,npcs,tracking,button} = shop(4)
  const label = '選擇灰燼甲殼'
  click(label,1)
  const second = button(kind === '不同列' ? '選擇+1 鐵頂盔' : label)!
  if (kind === '數量') pack[0].quantity--
  if (kind === '價格') npcs[0].sellFactor = 2
  if (kind === '距離') npcs[0].inReach = false
  if (kind === '追蹤') tracking.trackedRecipeId = 'veil-fang'
  if (kind === '頁籤') click('購買')
  if (kind === '捲動') button(label)!.parent!.parent!.scrollTop++
  // 切頁會同步重繪，直接投遞第二下到事件原本指向的按鈕。
  second.onclick!({ detail:2 })
  if (button('確認賣出')) click('確認賣出')
  expect(dispatch).not.toHaveBeenCalled()
})

it('移除再勾選之後舊的數量按鈕不能改回整疊', () => {
  const {click,button,dispatch} = shop(4)
  const all = button('選取全部數量')!
  click('選擇灰燼甲殼')
  click('選擇灰燼甲殼')
  all.onclick!({detail:0})
  click('賣出灰燼甲殼')
  expect(dispatch).toHaveBeenCalledWith({type:'sell-batch',npcId:'merchant',lines:[
    {itemId:'ash-shell',enhancement:0,quantity:1,unitPrice:1},
  ]})
})

it.each(['quest', 'bound', 'timed', 'zero'])('快賣無法送出受保護的道具（%s）', kind => {
  const {button,pack,render,dispatch} = shop()
  if (kind === 'timed') Object.assign(pack[0], {remainingMs:900})
  else Object.assign(pack[0].item, kind === 'zero' ? {price:0} : {[kind]:true})
  render()
  const choice = button('選擇灰燼甲殼')!
  expect(choice.disabled).toBe(true)
  choice.onclick!({detail:1})
  choice.onclick!({detail:2})
  expect(dispatch).not.toHaveBeenCalled()
})

it('確認強化快賣前其他道具消失，重新核對相同商店與該件裝備後成交', () => {
  const {click,pack,render,dispatch} = shop(1, 'veil-fang')
  click('選擇+1 鐵頂盔',1)
  click('選擇+1 鐵頂盔',2)
  pack.shift()
  render()
  click('確認賣出')
  expect(dispatch).toHaveBeenCalledWith({type:'sell-batch',npcId:'merchant',lines:[
    {itemId:'iron-helm',enhancement:1,quantity:1,unitPrice:55},
  ]})
})

it('兩件超過金幣上限時仍能快賣合法的一件', () => {
  const {click,button,dispatch} = shop(2,undefined,1_999_999_999)
  click('選取全部數量')
  expect(button('賣出灰燼甲殼')?.disabled).toBe(true)
  click('選擇灰燼甲殼',1)
  click('選擇灰燼甲殼',2)
  expect(dispatch).toHaveBeenCalledWith({type:'sell-batch',npcId:'merchant',lines:[
    {itemId:'ash-shell',enhancement:0,quantity:1,unitPrice:1},
  ]})
})

it('未勾選就能逐件增加至可售上限，減至零取消該列，不會成交', () => {
  const {button,click,dispatch} = shop(5,'veil-fang')
  const label = '選擇灰燼甲殼，保留 3／可售 2，取消追蹤配方即可解除保留'
  expect(button('增加數量')?.disabled).toBe(false)
  click('增加數量')
  expect(button(label)?.getAttribute('aria-pressed')).toBe('true')
  click('增加數量')
  expect(button('增加數量')?.disabled).toBe(true)
  click('減少數量')
  click('減少數量')
  expect(button(label)?.getAttribute('aria-pressed')).toBe('false')
  expect(button('減少數量')?.disabled).toBe(true)
  expect(dispatch).not.toHaveBeenCalled()
})

it('查看材料用途和強化裝備時保留原賣單，移除道具後切換預覽', () => {
  const {preview,button,click,pack,render,dispatch} = shop(5)
  expect(preview()).toContain('蛾翼短刃')
  const helm = button('選擇+1 鐵頂盔')!
  helm.parent!.onpointerenter!()
  expect(preview()).toContain('+1 鐵頂盔')
  expect(preview()).toContain('單價 55 金幣')
  expect(preview()).toContain('防禦 +3')
  expect(helm.getAttribute('aria-pressed')).toBe('false')
  button('選擇灰燼甲殼')!.parent!.onfocusin!()
  expect(preview()).toContain('灰燼甲殼')
  expect(dispatch).not.toHaveBeenCalled()
  click('賣出灰燼甲殼')
  expect(dispatch).toHaveBeenCalledWith({type:'sell-batch',npcId:'merchant',lines:[
    {itemId:'ash-shell',enhancement:0,quantity:1,unitPrice:1},
  ]})
  pack.shift()
  render()
  expect(preview()).toContain('+1 鐵頂盔')
})

it('試穿比較用背包中該強化階的數值，角色數值變動後仍預覽同一件', () => {
  const {preview,click,pack,character,render} = shop()
  Object.assign(pack[1], {statsIfEquipped:{...character.derived,defense:13}})
  click('選擇+1 鐵頂盔')
  expect(preview()).toContain('防禦 10 → 13 (+3)')
  character.derived.defense = 20
  Object.assign(pack[1], {statsIfEquipped:{...character.derived,defense:23}})
  render()
  expect(preview()).toContain('防禦 20 → 23 (+3)')
})

it('搜尋只預覽可見項目，找不到清空說明，缺少試穿結果不能借用未強化的數值', () => {
  const {search,preview,dispatch} = shop(5,'veil-fang')
  expect(preview()).toContain('灰燼甲殼')
  search('頂盔')
  expect(preview()).toContain('+1 鐵頂盔')
  expect(preview()).not.toContain('→')
  search('不存在')
  expect(preview()).toBe('沒有符合的道具')
  search('')
  expect(preview()).toContain('灰燼甲殼')
  expect(dispatch).not.toHaveBeenCalled()
})

it('試穿結果消失時不留下過期比較，重新取得後繼續更新', () => {
  const {pack,character,click,preview,render} = shop()
  Object.assign(pack[1], {statsIfEquipped:{...character.derived,defense:13}})
  click('選擇+1 鐵頂盔')
  expect(preview()).toContain('防禦 10 → 13 (+3)')
  pack[1].statsIfEquipped = null
  render()
  expect(preview()).not.toContain('→')
  Object.assign(pack[1], {statsIfEquipped:{...character.derived,defense:13}})
  render()
  expect(preview()).toContain('防禦 10 → 13 (+3)')
})

it('高階變身卷軸分別列卷軸上限、當前可選階與下一階最低等級', () => {
  const {replaceFirst,character,render,preview} = shop()
  replaceFirst('transform-scroll-4')
  expect(preview()).toContain('卷軸上限 4 階')
  expect(preview()).toContain('目前最高 1 階')
  expect(preview()).toContain('2 階需 15 級')
  character.level = 40
  render()
  expect(preview()).toContain('目前最高 3 階')
  expect(preview()).toContain('4 階需 41 級')
  character.level = 41
  render()
  expect(preview()).toContain('目前最高 4 階')
  expect(preview()).not.toContain('階需')
})

it('精華即時顯示已用數量與可否使用，先判斷最低等級再判斷上限', () => {
  const {replaceFirst,character,render,preview} = shop()
  character.essenceUsed = 5
  replaceFirst('ember-essence')
  expect(preview()).toContain('已使用 5 / 5')
  expect(preview()).toContain('最低 30 級')
  expect(preview()).toContain('等級不足')
  expect(preview()).not.toContain('已經用到上限')
  character.level = 30
  render()
  expect(preview()).toContain('餘燼精華已經用到上限')
  expect(preview()).not.toContain('等級不足')
  character.essenceUsed = 4
  render()
  expect(preview()).toContain('已使用 4 / 5')
  expect(preview()).toContain('可分配屬性點數 +1')
  expect(preview()).not.toContain('已經用到上限')
})

it('快賣售罄後聚焦下一個可見道具，預覽與焦點一致', () => {
  const {pack,render,click,preview,restoredFocus} = shop()
  click('選擇灰燼甲殼',1)
  click('選擇灰燼甲殼',2)
  pack.shift()
  render()
  expect(preview()).toContain('+1 鐵頂盔')
  expect(restoredFocus()).toBe('選擇+1 鐵頂盔')
})

it('快賣最後一個符合搜尋的物品後焦點回到搜尋欄', () => {
  const {pack,render,click,search,preview,restoredFocus} = shop()
  search('甲殼')
  click('選擇灰燼甲殼',1)
  click('選擇灰燼甲殼',2)
  pack.shift()
  render()
  expect(preview()).toBe('沒有符合的道具')
  expect(restoredFocus()).toBe('搜尋背包')
})

it('快賣後下一幀前回到搜尋欄打字，重繪時不搶回焦點', () => {
  const {pack,render,click,search,preview,restoredFocus} = shop()
  click('選擇灰燼甲殼',1)
  click('選擇灰燼甲殼',2)
  pack.shift()
  search('鐵頂')
  render()
  expect(preview()).toContain('+1 鐵頂盔')
  expect(restoredFocus()).toBe('搜尋背包')
})
