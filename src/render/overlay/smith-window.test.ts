import { afterEach, expect, it, vi } from 'vitest'
import type { Game } from '../../core/game'
import { itemInfo, type ItemInfo } from '../../core/items'
import { enhancementData } from '../../data/enhancement'
import { equipmentSlots } from '../../data/equipment'
import { classes } from '../../data/classes'
import { items } from '../../data/items'
import { weaponTypes } from '../../data/weapons'
import { createForgeShop, createForgeStorage } from './forge-trade'

afterEach(() => vi.unstubAllGlobals())

class ElementStub {
  parent?: ElementStub
  children: (ElementStub | string)[] = []
  get isConnected(): boolean { return this.tag === 'root' || !!this.parent?.isConnected }
  constructor(readonly tag: string) {}
  value = ''
  get valueAsNumber() { return this.value === '' ? NaN : Number(this.value) }
  scrollTop = 0
  style = { paddingBottom: '' }
  oninput?: (event: InputEvent) => void
  dataset = {}
  classList = { add() {}, toggle() {} }
  attrs = new Map<string, string>()
  getAttribute(key: string) { return this.attrs.get(key) }
  setAttribute(key: string, value: string) { this.attrs.set(key, value); if (key === 'value') this.value = value }
  addEventListener(event: string, fn: (event: { detail: number; timeStamp: number; clientX: number; clientY: number }) => void) {
    if (event === 'click') this.click = () => fn({ detail: 1, timeStamp: performance.now(), clientX: 20, clientY: 40 })
  }
  click = () => {}
  contains() { return false }
  append(...children: (ElementStub | string)[]) {
    for (const child of children) if (child instanceof ElementStub) child.parent = this
    this.children.push(...children)
  }
  after(next: ElementStub) {
    if (!this.parent) return
    next.parent = this.parent
    this.parent.children.splice(this.parent.children.indexOf(this) + 1, 0, next)
  }
  replaceChildren(...children: (ElementStub | string)[]) { this.children = []; this.append(...children) }
  replaceWith(next: ElementStub) { this.after(next); this.remove() }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this)
    this.parent = undefined
  }
  set textContent(value: string) { this.replaceChildren(value) }
  get textContent(): string {
    return this.children.map(child => typeof child === 'string' ? child : child?.textContent).join('')
  }
  find(label: string): ElementStub | undefined {
    if (this.attrs.get('aria-label') === label) return this
    for (const child of this.children) {
      const result = child instanceof ElementStub && child.find(label)
      if (result) return result
    }
  }
}

function shop(npcId = 'hearth-smith') {
  const root = new ElementStub('root')
  let frame = 0
  const frames = new Map<number, () => void>()
  function render() {
    const pending = Array.from(frames.values())
    frames.clear()
    for (const tick of pending) tick()
  }
  vi.stubGlobal('document', {createElement: (tag: string) => new ElementStub(tag)})
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('MutationObserver', class { observe() {} })
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => { frames.set(++frame, fn); return frame })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
  vi.stubGlobal('queueMicrotask', () => {})
  const dispatch = vi.fn(() => ({ok:true}))
  const equipment: Record<string, (ItemInfo | null)[]> = {weapon:[null], offhand:[null]}
  const inventory = {equipment, weight:8, capacity:60, gold:40, pack:[
    {item:itemInfo(items, 'ash-shell'), quantity:8, remainingMs:null as number | null},
  ]}
  const npcs = [{id:npcId, inReach:true, stock:['hp-potion','iron-sword','twin-daggers','ash-arrow'].map(id => ({item:itemInfo(items,id),price:30})), sellFactor:1}]
  const character = {classId:'warden', level:1, hp:40, derived:{...classes.warden.base,meleeDamage:21,meleeHit:10}}
  const previewEquipment = vi.fn((id:string) => ({
    slot:'weapon', index:0, current:equipment.weapon[0],
    reason:id === 'twin-daggers' ? 'class-not-allowed' : null,
    stats:id === 'twin-daggers' ? null : {...character.derived, meleeDamage:18, meleeHit:11},
  }))
  const storage = [{item:itemInfo(items,'iron-sword'), quantity:1}]
  const game = {previewEquipment,enhancementRules:{items,slots:equipmentSlots,enhancement:enhancementData},classes, equipmentSlots, weaponTypes, dispatch, snapshot: () => ({inventory,npcs,character,storage,storageInfo:{used:1,limit:80,withdrawFee:10}})} as unknown as Game
  const create = npcId === 'storekeeper' ? createForgeStorage : createForgeShop
  const view = create(root as unknown as HTMLElement, game)
  view.open(npcId)
  return {inventory,storage,npcs,previewEquipment,equipment,character,root,view,find:root.find.bind(root), dispatch, render, frames}
}

it.each(['hearth-smith','ferry-chandler','keep-armorer','port-merchant'])('%s 能開製作並切回購買', id => {
  const {find, render} = shop(id)
  expect(find('製作')).toBeDefined()
  find('製作')!.click()
  render()
  expect(find('選擇蛾翼短刃')).toBeDefined()
  find('購買')!.click()
  render()
  expect(find('搜尋商品')).toBeDefined()
})

it('一般商店不顯示製作', () => {
  expect(shop('merchant').find('製作')).toBeUndefined()
})

it('可製作只列材料與工錢足夠的裝備，按兩次及跨畫面連按只做一件', () => {
  const {find, render, dispatch} = shop()
  find('製作')!.click()
  render()
  expect(find('可製作')).toBeDefined()
  find('可製作')!.click()
  render()
  expect(find('選擇蛾翼短刃')).toBeUndefined()
  const craft = find('製作甲殼護胸')!
  craft.click()
  craft.click()
  render()
  find('製作甲殼護胸')!.click()
  expect(dispatch).toHaveBeenCalledExactlyOnceWith({type:'craft',npcId:'hearth-smith',recipeId:'carapace-vest'})
})

it('職業限制只篩穿戴，能追蹤尚未集齊的燼紋配方，切換分頁即廢止舊操作', () => {
  const {find, render, dispatch} = shop()
  find('製作')!.click()
  render()
  find('本職適用')!.click()
  render()
  find('武器')!.click()
  render()
  expect(find('選擇甲殼護胸')).toBeUndefined()
  expect(find('選擇燼紋長弓')).toBeUndefined()
  expect(find('燼紋')).toBeDefined()
  find('燼紋')!.click()
  render()
  expect(find('選擇蛾翼短刃')).toBeUndefined()
  find('選擇燼紋長劍')!.click()
  render()
  find('製作燼紋長劍')!.click()
  const track = find('追蹤配方')!
  track.click()
  expect(dispatch).toHaveBeenCalledExactlyOnceWith({type:'track-recipe',recipeId:'brand-sword'})
  render()
  const next = find('追蹤配方')!
  find('購買')!.click()
  next.click()
  expect(dispatch).toHaveBeenCalledTimes(1)
})

it('海岸可單獨篩選四區配方，與燼紋互斥，保留防具篩選', () => {
  const {find, render} = shop('port-merchant')
  for (const label of ['製作', '防具', '燼紋', '海岸']) {
    find(label)!.click()
    render()
  }
  expect(find('選擇鹽晶長弓')).toBeUndefined()
  expect(find('選擇甲殼護胸')).toBeUndefined()
  for (const set of ['鹽晶', '纜鋼', '閘銅', '鏡銀']) expect(find('選擇' + set + '板甲')).toBeDefined()
  find('燼紋')!.click()
  render()
  expect(find('選擇鏡銀板甲')).toBeUndefined()
  expect(find('選擇燼紋重甲')).toBeDefined()
  find('燼紋')!.click()
  render()
  expect(find('選擇甲殼護胸')).toBeDefined()
})

it('工坊預設開啟購買，切到製作後重新開店仍從購買開始', () => {
  const {find,view,render} = shop()
  expect(find('搜尋商品')).toBeDefined()
  find('製作')!.click()
  render()
  expect(find('製作蛾翼短刃')).toBeDefined()
  view.open('hearth-smith')
  expect(find('搜尋商品')).toBeDefined()
})

it('同一幀改選配方後，舊按鈕不能再送出先前的製作', () => {
  const {find,render,dispatch} = shop()
  find('製作')!.click()
  render()
  find('選擇甲殼護胸')!.click()
  render()
  const stale = find('製作甲殼護胸')!
  find('選擇蛾翼短刃')!.click()
  stale.click()
  expect(dispatch).not.toHaveBeenCalled()
})

it.each(['製作', '選擇HP 藥水', '重開'])('購買畫面失效後不能送出舊單（%s）', action => {
  const {find,view,dispatch,render} = shop()
  const submit = find('購買HP 藥水')!
  if (action === '重開') {
    view.close()
    view.open('hearth-smith')
  } else find(action)!.click()
  submit.click()
  expect(dispatch).not.toHaveBeenCalled()
  render()
  if (action === '製作') {
    find('購買')!.click()
    render()
  }
  find('購買HP 藥水')!.click()
  expect(dispatch).toHaveBeenCalledExactlyOnceWith({type:'buy',itemId:'hp-potion',enhancement:0,quantity:1})
})

it.each(['重選','改選'])('%s灰燼箭後同一幀輸入五支，預覽和成交數量一致', action => {
  const {find,render,npcs,inventory,root,dispatch} = shop()
  inventory.gold = 10
  npcs[0].stock.find(entry => entry.item?.id === 'ash-arrow')!.price = 2
  if (action === '重選') find('選擇灰燼箭')!.click()
  render()
  const stale = find('數量')!
  find('選擇灰燼箭')!.click()
  const input = find('數量')!
  input.value = '5'
  input.oninput!({} as InputEvent)
  render()
  expect(find('數量')!.value).toBe('5')
  expect(stale.isConnected).toBe(false)
  expect(root.textContent).toContain('合計 10 金幣')
  expect(root.textContent).toContain('金幣 10 → 0')
  find('購買灰燼箭')!.click()
  expect(dispatch).toHaveBeenCalledExactlyOnceWith({type:'buy',itemId:'ash-arrow',enhancement:0,quantity:5})
})

it.each(['金幣','單價','下架'])('結帳前商品或餘額變動（%s）不執行舊報價，也不改買其他商品', change => {
  const {find,render,npcs,inventory,root,dispatch} = shop()
  const submit = find('購買HP 藥水')!
  if (change === '金幣') inventory.gold++
  if (change === '單價') npcs[0].stock[0].price++
  if (change === '下架') npcs[0].stock.shift()
  submit.click()
  render()
  expect(dispatch).not.toHaveBeenCalled()
  expect(root.textContent).toContain('交易內容已變動')
  if (change === '下架') {
    expect(find('購買鍛鐵長劍')).toBeUndefined()
    expect(find('購買HP 藥水')).toBeUndefined()
  } else {
    find('購買HP 藥水')!.click()
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({type:'buy',itemId:'hp-potion',enhancement:0,quantity:1})
  }
})

it('購買數量只接受十進位正整數，修正後可結帳，連按只買一次', () => {
  const {find,render,inventory,dispatch} = shop()
  inventory.gold = 600
  render()
  const input = find('數量')!
  const submit = find('購買HP 藥水')!
  for (const value of ['', '-1', '0', '1.5', '1e1']) {
    input.value = value
    input.oninput!({} as InputEvent)
    submit.click()
    expect(dispatch).not.toHaveBeenCalled()
  }
  input.value = '2'
  input.oninput!({} as InputEvent)
  let time = 100
  vi.stubGlobal('performance', {now: () => time})
  submit.click()
  submit.click()
  render()
  find('購買HP 藥水')!.click()
  expect(dispatch).toHaveBeenCalledExactlyOnceWith({type:'buy',itemId:'hp-potion',enhancement:0,quantity:2})
  time += 350
  find('購買HP 藥水')!.click()
  expect(dispatch).toHaveBeenCalledTimes(2)
})

it('連續選購時保留後開角色視窗的 Esc 優先順序，商店只有一個更新排程', () => {
  const {root,find,render,frames,view,dispatch} = shop()
  const character = new ElementStub('section')
  root.append(character)
  const stale = find('購買HP 藥水')!
  find('選擇灰燼箭')!.click()
  find('選擇鍛鐵長劍')!.click()
  expect(root.children.at(-1) === character).toBe(true)
  expect(stale.isConnected).toBe(false)
  stale.click()
  expect(dispatch).not.toHaveBeenCalled()
  expect(frames.size).toBe(1)
  render()
  expect(frames.size).toBe(1)
  const choice = find('選擇灰燼箭')!
  view.close()
  choice.click()
  expect(frames.size).toBe(0)
  expect(find('商店')).toBeUndefined()
})

it('5 級守爐衛須先卸盾才能裝甲殼巨劍，卸盾後即時更新', () => {
  const {find,render,character,equipment,root} = shop()
  character.level = 5
  equipment.offhand[0] = itemInfo(items,'wooden-buckler')
  find('製作')!.click()
  render()
  find('選擇甲殼巨劍')!.click()
  render()
  expect(root.textContent).toContain('先卸下盾牌')
  expect(root.textContent).not.toContain('可穿戴')
  equipment.offhand[0] = null
  render()
  expect(root.textContent).toContain('可穿戴')
  expect(root.textContent).toContain('近戰傷害 21 → 18 (-3)')
})

it('選擇武器即比較當前強化裝備，僅在換裝或能力變化時刷新', () => {
  const {find,render,equipment,character,previewEquipment,root,dispatch} = shop()
  equipment.weapon[0] = {...itemInfo(items,'rusty-sword')!,enhancement:6}
  find('選擇鍛鐵長劍')!.click()
  render()
  expect(root.textContent).toContain('武器攻擊 +5')
  expect(root.textContent).toContain('+6 生鏽短劍')
  expect(root.textContent).toContain('近戰傷害 21 → 18 (-3)')
  expect(root.textContent).toContain('近戰命中 10 → 11 (+1)')
  expect(root.textContent).toContain('下一階 +1')
  render()
  expect(previewEquipment).toHaveBeenCalledExactlyOnceWith('iron-sword')
  // 當前裝備未跨低血量門檻，候選裝備的 HP 上限仍可能讓被動改變。
  character.hp++
  render()
  expect(previewEquipment).toHaveBeenCalledTimes(2)
  character.derived.meleeDamage = 19
  render()
  expect(root.textContent).toContain('近戰傷害 19 → 18')
  equipment.weapon[0] = null
  render()
  expect(root.textContent).not.toContain('+6 生鏽短劍')
  expect(dispatch).not.toHaveBeenCalled()
})

it('無法穿的武器仍可買，只列限制與本身的加成，不列假換裝差異', () => {
  const {find,render,dispatch,root} = shop()
  find('選擇煙燼雙刃')!.click()
  render()
  expect(root.textContent).toContain('本職不適用')
  expect(root.textContent).toContain('雙短刃（雙手）')
  expect(root.textContent).not.toContain('近戰傷害')
  find('購買煙燼雙刃')!.click()
  expect(dispatch).toHaveBeenCalledExactlyOnceWith({type:'buy',itemId:'twin-daggers',enhancement:0,quantity:1})
})

it('箭矢顯示命中追加傷害與每疊上限', () => {
  const {find,render,root,previewEquipment} = shop()
  find('選擇灰燼箭')!.click()
  render()
  expect(root.textContent).toContain('命中追加傷害 +0')
  expect(root.textContent).toContain('每疊上限 500 支')
  expect(previewEquipment).not.toHaveBeenCalled()
})

it('回血只更新換裝差異，保留中文組字和商品說明的捲動位置', () => {
  const {find,render,character,previewEquipment} = shop()
  find('選擇鍛鐵長劍')!.click()
  render()
  const search = find('搜尋商品')!
  const detail = find('商品說明')!
  detail.scrollTop = 43
  vi.stubGlobal('InputEvent', class { isComposing = true })
  search.value = 'ㄉㄨㄢ'
  search.oninput!(new InputEvent('input'))
  previewEquipment.mockReturnValueOnce({
    slot:'weapon',index:0,current:null,reason:null,stats:{...character.derived,meleeDamage:16},
  })
  character.hp++
  render()
  expect(find('搜尋商品') === search).toBe(true)
  expect(search.value).toBe('ㄉㄨㄢ')
  expect(find('商品說明') === detail).toBe(true)
  expect(detail.scrollTop).toBe(43)
  expect(detail.textContent).toContain('近戰傷害 21 → 16 (-5)')
})

it('切換商品分類後可立即選品，上一個分類的購買按鈕不能成交', () => {
  const {find, dispatch} = shop()
  const oldSubmit = find('購買HP 藥水')!
  find('裝備')!.click()
  oldSubmit.click()
  expect(dispatch).not.toHaveBeenCalled()
  expect(find('選擇HP 藥水')).toBeUndefined()
  find('選擇煙燼雙刃')!.click()
  expect(find('購買煙燼雙刃')).toBeDefined()
})

it('倉庫取出後立刻切到存入，同位置第一下可成交，同頁重複點擊仍只存一次', () => {
  const {find, render, dispatch} = shop('storekeeper')
  let time = 100
  vi.stubGlobal('performance', {now: () => time})
  find('取出')!.click()
  find('取出鍛鐵長劍')!.click()
  render()
  expect(dispatch).toHaveBeenNthCalledWith(1, {type:'withdraw',itemId:'iron-sword',enhancement:0,quantity:1})
  time += 200
  find('存入')!.click()
  find('存入灰燼甲殼')!.click()
  render()
  expect(dispatch).toHaveBeenNthCalledWith(2, {type:'deposit',itemId:'ash-shell',enhancement:0,quantity:1})
  time += 100
  find('存入灰燼甲殼')!.click()
  expect(dispatch).toHaveBeenCalledTimes(2)
})

it.each(['賣出','存入','取出'])('%s 時回血跨過背包裝備的被動門檻，不重建明細或重設捲動', mode => {
  const sale = mode === '賣出'
  const {find,render,character,inventory,storage,root} = shop(sale ? 'merchant' : 'storekeeper')
  const pendant = {item:itemInfo(items,'warden-oath-pendant'),quantity:1,remainingMs:null,
    statsIfEquipped:{...character.derived, damageReduction:5}}
  character.level = 41
  inventory.pack.push(pendant)
  find(mode)!.click()
  render()
  if (sale) {
    find('選擇灰燼甲殼')!.click()
    render()
  }
  const detail = sale ? find('調整灰燼甲殼')!.parent! : find(mode === '存入' ? '選擇灰燼甲殼' : '選擇鍛鐵長劍')!.parent!
  const field = find(sale ? '灰燼甲殼 數量' : '數量')!
  detail.scrollTop = 57
  character.hp++
  pendant.statsIfEquipped.damageReduction = 0
  render()
  expect(detail.isConnected).toBe(true)
  expect(detail.scrollTop).toBe(57)
  expect(field.isConnected).toBe(true)
  if (mode === '取出') storage[0].quantity = 2
  else inventory.pack[0].quantity = 7
  render()
  expect(root.textContent).toContain(mode === '取出' ? '鍛鐵長劍 ×2' : '灰燼甲殼 ×7')
})

it('賣單忽略限時倒數和進貨價，仍反映到期移除及賣價變動', () => {
  const {find,render,inventory,npcs,root} = shop()
  const charm = {item:itemInfo(items,'ember-waymark'),quantity:1,remainingMs:61000}
  inventory.pack.push(charm)
  find('賣出')!.click()
  render()
  find('選擇灰燼甲殼')!.click()
  render()
  const receipt = find('調整灰燼甲殼')!.parent!
  expect(root.textContent).toContain('限時道具')
  receipt.scrollTop = 42
  charm.remainingMs = 59000
  npcs[0].stock[0].price++
  render()
  expect(receipt.isConnected).toBe(true)
  expect(receipt.scrollTop).toBe(42)
  inventory.pack.pop()
  render()
  expect(root.textContent).not.toContain('限時道具')
  expect(root.textContent).toContain('賣得 1 金幣')
  npcs[0].sellFactor = 2
  render()
  expect(root.textContent).toContain('請清空後重選')
  expect(root.textContent).toContain('單價 2')
})
