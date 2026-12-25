import { classicAction, currentLayout, keyLabels } from '../classic-keys'
import { buffItemHint } from '../buff-text'
import type { Command, Game, RejectReason, Snapshot } from '../../core/game'
import { toLocal } from '../../core/overland'
import { tileOf } from '../../core/map'
import type { HotbarEntry } from '../../core/hotbar'
import { visibleLoot } from '../../play-session'
import { itemIcon, skillIcon, npcTexture } from '../art'
import { targetsEnemySpell } from '../../core/skills'
import { companionTargeting, spellTargeting } from '../companion-targeting'
import { carryReadout, satietyHint } from '../item-labels'
import { placeLabel } from '../place-name'
import { hotbarPages } from '../hotbar-page'
import { deathGradeLabels, rejectMessages } from './labels'
import { expText } from './exp-text'
import { artIcon } from './item-parts'
import { button, el } from './dom'

type Bindings = Readonly<Record<string,() => void>>
type Reject = (reason:RejectReason,command:Command) => void
let refresh: ((view:Snapshot)=>void) | undefined
let report: ((text:string,color?:string)=>void) | undefined
export const hovered:{index:number|null}={index:null}
export const announce=(text:string,color?:string)=>report?.(text,color)
export const paintControls=(state:Snapshot)=>refresh?.(state)
export function readControlsLog(): readonly string[] {
  return Array.from(document.querySelectorAll('#overlay .combat-log > div'), line => line.textContent ?? '')
}
const payload='application/x-ember-slot'

const keys = [
  ['KeyI','背包','Tab','inventory'],
  ['KeyE','裝備','E','equipment'],
  ['KeyC','角色','C','character'],
  ['KeyK','技能','K','skills'],
  ['KeyJ','任務','J','quest'],
  ['KeyO','選項','O','options'],
] as const

const inscribe=(node:HTMLElement,value:string)=>{if(node.textContent!==value) node.textContent=value}
const control=(event:KeyboardEvent)=>event.target instanceof Element && !!event.target.closest('input,textarea,select,[contenteditable]')
function useKeys(root:HTMLElement,game:Game,move:Bindings) {
  let traversing=false
  document.addEventListener('pointerdown',()=>{traversing=false},true)
  window.addEventListener('keydown',(event)=>{
    if (event.isComposing || event.keyCode===229 || event.altKey || event.metaKey || event.defaultPrevented) return
    if (document.querySelector('dialog[open],#enter-world:not([hidden])') || root.querySelector('.confirm-scrim,.forge-entry')) return
    const code=event.code
    if (code==='Tab' && event.target instanceof Element &&
        event.target.closest('.smith-tracker')?.querySelector('[aria-expanded=true]')) return
    if (code==='Tab' && event.target instanceof Element && event.target.closest('.trade-vault,.forge-bag[data-mode=vault] .item-card')) return
    if (event.target instanceof Element && event.target.closest('.trade-shop') &&
        ['Tab','Space','Enter','NumpadEnter'].includes(code)) return
    if (code==='Escape'){
      if (spellTargeting.pending()) {
        event.preventDefault()
        event.stopPropagation()
        spellTargeting.cancel()
        return
      }
      if(companionTargeting.pending()!==null||document.body.classList.contains('picking-enhance')||root.querySelector('.item-card'))return
      const close=Array.from(root.querySelectorAll<HTMLButtonElement>(':scope > .window [aria-label="關閉"],.reset-window [aria-label="取消重置"]')).at(-1)
      if(close) {
        event.preventDefault()
        event.stopPropagation()
        if(!event.repeat) close.click()
      }
      return
    }
    if (root.querySelector('.scrim') || control(event))return
    if (code==='Tab' && (event.shiftKey || traversing)) {
      traversing=true
      event.stopPropagation()
      return
    }
    if(!game.snapshot().character)return
    let name=classicAction(currentLayout(),event)
    if (!event.shiftKey) {
      if (code==='Tab' && !event.ctrlKey) name='Tab'
      if (event.ctrlKey && (code==='KeyA' || code==='KeyS')) name='Ctrl'+code
    }
    if (!name || !Object.hasOwn(move,name))return
    event.preventDefault()
    // 讓同在 window 捕獲階段的首次音訊操作仍能收到按鍵，擋住後續目標與冒泡。
    event.stopPropagation()
    if(!event.repeat)move[name]()
  },true)
}

function decorate(root:HTMLElement,game:Game,buttons:Map<string,HTMLButtonElement>){
  const titles = ['背包','裝備','角色資訊','技能','任務紀錄','選項']
  const npcs = { 'quest-window':'quest-giver','dialogue-window':'guard','priest-window':'priest','recruiter-window':'recruiter','teleport-window':'teleporter','ferry-window':'ferryman' } as const
  new MutationObserver((records)=>{
    for (const record of records) {
      for (const panel of Array.from(record.addedNodes)){
        if (!(panel instanceof HTMLElement) || !panel.classList.contains('window')) continue
        const h2=panel.querySelector('h2')
        for(const [type,role] of Object.entries(npcs)){
          if(h2 && panel.classList.contains(type)){
            const npc=game.snapshot().npcs.find(n=>n.role===role && n.inReach)
            if(npc)h2.prepend(artIcon(npcTexture(npc.id,npc.role)))
          }
        }
        if (panel.classList.contains('quest-log-window')){
          const {quests,settlements}=game.snapshot()
          const current=quests.find(q=>q.status==='active' || q.status==='ready') ?? quests.find(q=>q.status==='available')
          if(current){
            const target=game.world.maps[current.mapId]?.npcs?.find(n=>n.id===current.npcId)?.name
            const place=settlements.find(t=>t.id===current.settlementId)?.name
            panel.querySelector('header')?.after(el('div',{class:'commission'},
              el('strong',{},current.status==='available'?'可接取　'+current.name:'回報地點'),
              el('span',{},[place,target].filter(Boolean).join('　／　'))))
          }
        }
      }
    }
    const blocking = Array.from(root.querySelectorAll<HTMLElement>(':scope > .scrim,:scope > .forge-entry')).at(-1)
    for(const section of Array.from(root.children)) {
      if(section instanceof HTMLElement) section.inert=!!blocking && blocking!==section
    }
    if(blocking && !blocking.contains(document.activeElement)) {
      blocking.querySelector<HTMLElement>('input[name=name], button[aria-label^=取消],button[aria-label=關閉]')?.focus({preventScroll:true})
    }
    keys.forEach(([key],i)=>buttons.get(key)?.setAttribute('aria-pressed',String(!!root.querySelector('.window[aria-label="'+titles[i]+'"]'))))
    root.toggleAttribute('data-paired', !!root.querySelector('.slot-left') && !!root.querySelector('.slot-right'))
  }).observe(root,{childList:true})
}
function readDrop(event:DragEvent,s:Snapshot):HotbarEntry|null{
  try{
    const value=JSON.parse(event.dataTransfer?.getData(payload)??'')
    if(value?.kind==='skill' && s.skills.some(x=>x.id===value.skillId))return {kind:'skill',skillId:value.skillId}
    if(value?.kind==='item' && s.inventory.pack.some(x=>x.item.id===value.itemId && x.item.kind==='consumable'))return {kind:'item',itemId:value.itemId}
  } catch {return null}
  return null
}
export function mountControls(root:HTMLElement,game:Game,toggles:Bindings,onRejected:Reject){
  function send(command:Command){
    const result=game.dispatch(command)
    if(!result.ok){
      onRejected(result.reason,command)
      if(!['needs-allocation','needs-target','needs-form'].includes(result.reason))announce(rejectMessages[result.reason],'#ffada2')
    }
    return result.ok
  }
  function loot(){
    const snapshot=game.snapshot()
    const {player}=snapshot
    const groundItems=visibleLoot(game,snapshot)
    const distance=(t:{x:number,y:number})=>Math.max(Math.abs(player.x-t.x),Math.abs(player.y-t.y))
    const nearest=groundItems.filter(t=>distance(t)<=1).sort((a,b)=>distance(a)-distance(b))[0]
    if(!nearest && snapshot.groundItems.some(item=>distance(item)<=1)) return
    if(!nearest) return announce('腳邊沒有可撿取的物品。請先靠近掉落物。','#ffcb88')
    send({type:'pick-up',groundItemId:nearest.id})
  }
  const nav=el('nav',{class:'realm-nav','aria-label':'遊戲功能'})
  const buttons=new Map<string,HTMLButtonElement>()
  keys.forEach(([code,title,key,path])=>{
    const main=button('',title,toggles[code])
    main.append(artIcon('illustrations/ui/'+path))
    main.append(el('span',{},title),el('kbd',{},key))
    main.title=title+'　'+key+(code==='KeyI'?' 或 I':code==='KeyE'?' 或 Ctrl + A':'')
    main.dataset.command=code
    buttons.set(code,main)
    nav.append(main)
  })
  decorate(root,game,buttons)
  const page=(to:number)=>{
    if(hotbarPages.current()===to) return
    spellTargeting.cancel()
    hotbarPages.step(1)
  }
  const actions:Record<string,()=>void> = {Tab:toggles.KeyI, F1:()=>page(0), F2:()=>page(1), F3:toggles.KeyK, F4:loot, CtrlKeyA:toggles.KeyE, CtrlKeyS:toggles.KeyK}
  for(let index=0;index<8;index++){
    const fn=()=>{
      const slot=hotbarPages.slotOf(index)
      const { hotbar, spaceId, mapId }=game.snapshot()
      const entry=hotbar[slot]
      if (entry?.kind==='skill' && !entry.formBlocked && targetsEnemySpell(game.skills[entry.effectiveSkillId])) {
        spellTargeting.begin({slot, spaceId:spaceId ?? mapId, skillId:entry.skill.id, effectiveSkillId:entry.effectiveSkillId})
        return
      }
      spellTargeting.cancel()
      send({type:'use-hotbar',slot})
    }
    actions['F'+(index+5)]=fn
  }
  useKeys(root,game,actions)
  const rail=el('section',{class:'realm-controls','aria-label':'冒險狀態'})
  rail.hidden=true
  root.prepend(rail)
  const hp=el('span'),mp=el('span'),shield=el('span',{class:'ward'})
  const health=el('div',{class:'pool red'},el('b',{},'HP'),hp)
  const mana=el('div',{class:'pool blue'},el('b',{},'MP'),mp)
  const badge=el('img',{alt:''})
  const vitals=el('div',{class:'vitals'},health,mana)
  const mapName=el('b'), safety=el('span')
  const region=el('small'), coordinates=el('small')
  const place=el('div',{class:'premise'},el('div',{},mapName,region),coordinates,safety)
  const name=el('b'), rank=el('span'), exp=el('div',{class:'exp-ribbon'})
  const gold=el('span',{class:'crowns'}),weight=el('span',{'data-testid':'hud-weight'}),food=el('span'),ammo=el('span',{'data-testid':'hud-ammo'})
  const spare=el('span')
  const level=el('b'),expValue=el('span'),expRatio=el('span')
  exp.append(level,expRatio,expValue)
  const identity=el('section',{class:'identity'},el('div',{class:'char-line'},name,badge,rank),exp,vitals,el('div',{class:'purse-line'},ammo,gold,weight,food,spare),shield)
  const log=el('div',{class:'combat-log',role:'log','aria-label':'訊息欄','aria-live':'polite',tabindex:'0'})
  const pickup=button('','撿取',loot)
  const events=el('section',{class:'realm-events'},el('div',{class:'log-title'},'訊息欄',pickup),log)
  report=(text,color)=>{
    const line=el('div',{},text)
    if(color)line.style.color=color
    const atBottom=log.scrollHeight-log.scrollTop-log.clientHeight<4
    log.append(line)
    if(log.children.length>80) log.firstElementChild?.remove()
    if (atBottom) log.scrollTop=log.scrollHeight
  }
  const deck=el('section',{class:'shortcuts','aria-label':'快捷欄'})
  const tabs=[0,1].map(i=>button('','快捷欄第'+(i+1)+'頁',()=>page(i)))
  deck.append(el('div',{class:'shortcut-tabs'},...tabs))
  const grid=el('div',{class:'shortcut-grid'})
  const slots=Array.from({length:8},(_,i)=>{
    const b=button('','快捷格'+(i+1),actions['F'+(i+5)])
    b.dataset.index=String(i+1)
    b.onmouseenter=()=>{hovered.index=i}
    b.onmouseleave=()=>{hovered.index=null}
    b.ondragover=event=>{
      if(event.dataTransfer?.types.includes(payload)){
        event.preventDefault()
        b.classList.add('over')
      }
    }
    b.ondragleave=()=>b.classList.remove('over')
    b.ondrop=e=>{
      e.preventDefault()
      b.classList.remove('over')
      const entry=readDrop(e,game.snapshot())
      if(!entry)return
      const slot=hotbarPages.slotOf(i)
      if(send({type:'set-hotbar',slot,entry})) {
        const info=game.snapshot().hotbar[slot]
        const label=info?.kind==='item'?info.item.name:info?.skill.name
        announce('已把'+label+'放到第 '+(hotbarPages.current()+1)+' 頁 '+keyLabels()[i+4]+'。','#a9e0b2')
      }
    }
    grid.append(b)
    return b
  })
  deck.append(grid)
  const consolePanel=el('section',{class:'realm-console'},events)
  const hint=el('div',{class:'spell-target-hint',role:'status'})
  rail.append(hint,place,el('div',{class:'realm-panel'},identity,consolePanel,deck,nav))
  let lastPage=-1, lastMap='',lastZone:string|undefined,previous='',lastRefreshMs=-1
  let tutorial = false
  let lastLayout = ''
  const lastSlots=Array<string>(8).fill('')
  refresh=state=>{
    const spell=spellTargeting.validate(state)
    inscribe(hint,spell ? game.skills[spell.effectiveSkillId].name+'　選擇目標（Esc 取消）' : '')
    const c=state.character
    if(!c){rail.hidden=true;return}
    if(rail.hidden)rail.hidden=false
    const mode=currentLayout(), labels=keyLabels()
    const layoutChanged=lastLayout!==mode
    if (layoutChanged) {
      lastLayout=mode
      pickup.textContent='撿取 '+labels[3]
      pickup.title='撿取最近的掉落物　'+labels[3]
      tabs.forEach((tab,i)=>{
        tab.title='第 '+(i+1)+' 頁　'+labels[i]
        tab.replaceChildren(labels[i],el('small',{},'頁'+(i+1)))
      })
      const skills=buttons.get('KeyK')!
      skills.title='技能　K 或 '+labels[2]
      lastRefreshMs=-1
    }
    const location=toLocal(game.world,state.mapId,tileOf(state.player))
    inscribe(coordinates,`(${location.x}, ${location.y})`)
    if(state.mapId!==lastMap || state.zone?.id!==lastZone){
      lastMap=state.mapId
      lastZone=state.zone?.id
      const { name: worldName, detail } = placeLabel(game.world, state.mapId, state.zone?.name)
      inscribe(mapName,worldName)
      inscribe(region,detail)
      announce('進入'+worldName+'　·　'+deathGradeLabels[state.deathGrade],'#f3cd91')
    }
    // 遭遇開始前模擬時間會停住，快捷格仍可編輯。介面更新以實際經過時間節流。
    const now=performance.now()
    if(lastRefreshMs>=0 && now-lastRefreshMs<65 && lastPage===hotbarPages.current()) return
    lastRefreshMs=now
    const {inventory,shield:points}=state
    const signature=[c.name,c.className,c.level,c.hp,c.mp,c.derived.hpMax,c.derived.mpMax,c.exp,c.satiety,state.casualMode,points,inventory.gold,inventory.weight,inventory.capacity,inventory.ammo?.quantity,state.deathGrade].join('/')
    if(signature!==previous){
      previous=signature
      inscribe(safety,deathGradeLabels[state.deathGrade])
      place.dataset.grade=state.deathGrade
      if(badge.dataset.job!==c.classId){
        badge.dataset.job=c.classId
        badge.src='/detail/emblems/'+c.classId+'.png'
      }
      inscribe(name,c.name)
      inscribe(rank,c.className)
      inscribe(level,'Lv.'+c.level)
      const progress=expText(c)
      inscribe(expValue,progress.value)
      inscribe(expRatio,progress.ratio)
      exp.title='經驗 '+[expValue.textContent,expRatio.textContent].filter(Boolean).join('　')
      exp.style.setProperty('--full',progress.percent+'%')
      inscribe(gold,inventory.gold.toLocaleString('zh-TW'))
      const carry=carryReadout(inventory)
      const band=inventory.load==='normal'?'負重':carry.label
      inscribe(weight,`${band} ${carry.percent}`)
      inscribe(spare,'剩 '+carry.remaining)
      spare.title=carry.detail
      spare.dataset.load=inventory.load
      weight.title=carry.detail
      weight.dataset.load=inventory.load
      weight.setAttribute('aria-label',carry.detail)
      gold.title='金幣 '+gold.textContent
      gold.setAttribute('aria-label',gold.title)
      inscribe(food,'飽食 '+Math.floor(c.satiety*100/c.satietyMax)+'%')
      ammo.hidden=!inventory.ammo
      inscribe(ammo,inventory.ammo?'箭矢 '+inventory.ammo.quantity:'')
      food.title=satietyHint(c.satiety,state.casualMode)
      food.classList.toggle('warn',c.satietyLow)
      inscribe(hp,c.hp+' / '+c.derived.hpMax)
      inscribe(mp,c.mp+' / '+c.derived.mpMax)
      inscribe(shield,points>0?'護盾 '+points:'')
      health.style.setProperty('--full',Math.min(100,c.hp*100/c.derived.hpMax)+'%')
      mana.style.setProperty('--full',Math.min(100,c.mp*100/Math.max(1,c.derived.mpMax))+'%')
    }
    if(lastPage!==hotbarPages.current()){
      lastPage=hotbarPages.current()
      tabs.forEach((tab,i)=>tab.setAttribute('aria-pressed',String(i===lastPage)))
    }
    slots.forEach((b,index)=>{
      const hot=state.hotbar[hotbarPages.slotOf(index)]
      const skill=hot?.kind==='skill'?hot:null, stack=hot?.kind==='item'?hot:null
      const label=stack?.item.name??skill?.skill.name??'空格'
      const cd=skill?Math.ceil(skill.skill.cooldownRemainingMs/1000):0
      const count=stack?String(stack.quantity):skill?.formBlocked?'鎖':cd?cd+'s':''
      const code=[mode,label,count,skill?.effectiveSkillId,stack?.item.id].join('-')
      if(code===lastSlots[index])return
      lastSlots[index]=code
      b.replaceChildren(el('kbd',{},labels[index+4]))
      if(skill||stack)b.append(artIcon(skill?skillIcon(skill.effectiveSkillId):itemIcon(stack!.item.id)))
      if(count)b.append(el('span',{},count))
      b.classList.toggle('spent',!!(stack?.quantity===0||skill?.formBlocked||cd))
      b.classList.toggle('vacant',!hot)
      b.title=labels[index+4]+(mode==='function'?' ／ '+(index+1):'')+'　'+label+(skill?'　MP '+skill.skill.mpCost:stack?' × '+count:'　拖入技能或消耗品')
      const hint = stack ? buffItemHint(stack.item.id) : skill?.skill.description
      if (hint) b.title += '　' + hint
      b.ariaLabel=b.title
    })
    if (!tutorial) {
      announce('Tab 背包　E 裝備　雙擊穿脫')
      tutorial = true
    }
  }
}
