import { recipeOf, type Recipe } from '../../data/smith'
import { items } from '../../data/items'
import { countMaterial, previewCraft } from '../../core/smith'
import { materialSources, workshops } from '../../smith-sources'
import { button, el } from './dom'
import './smith-tracker.css'
import type { Command, Game } from '../../core/game'
import { sameSpace, toWorld } from '../../core/overland'
import type { World } from '../../core/world'

interface Destination {
  mapId:string
  name:string
  mapName:string
  x:number
  y:number
  npcId?:string
}

export function guideCommand(world:World, from:string, target:Destination):Command | null {
  if (!sameSpace(world,from,target.mapId)) return null
  if (target.npcId) return { type:'interact',npcId:target.npcId }
  const {x,y} = target
  return { type:'move',to:toWorld(world,target.mapId,{x,y}) }
}

export function progress(recipe:Recipe, counts:number[]) {
  let required = 0, gathered = 0
  recipe.materials.forEach(({quantity},i) => {
    required += quantity
    gathered += Math.min(quantity,counts[i])
  })
  return { gathered,required }
}

export function trackerNavigation(code:string, expanded:boolean):boolean {
  return (code === 'Tab' && expanded) || code === 'Enter' || code === 'NumpadEnter' || code === 'Space'
}

export function mountSmithTracker(root:HTMLElement, game:Game):void {
  const list = el('div',{class:'smith-routes'})
  const jumps = el('div',{class:'smith-jumps'})
  const status = el('span',{role:'status'})
  const stop = button('取消追蹤','取消追蹤',() => {
    if (game.snapshot().trackedRecipeId === current) game.dispatch({type:'track-recipe',recipeId:null})
  })
  const detail = el('div',{class:'smith-details'},el('div',{class:'smith-cost'},status,stop),jumps,list)
  const toggle = button('','製作追蹤',() => expand(!!detail.hidden))
  const box = el('section',{class:'smith-tracker','aria-label':'製作進度'},toggle,detail)
  let current:string | undefined
  let space:string | undefined
  let amounts:HTMLButtonElement[] = []
  let last = ''
  let warning = ''
  const blocked = () => root.querySelector('.window,.scrim,.forge-entry,[role="dialog"]')

  box.addEventListener('keydown',event => {
    if (!trackerNavigation(event.code,!detail.hidden) || blocked()) return
    event.stopPropagation()
    if (event.repeat && event.code !== 'Tab') event.preventDefault()
  })

  function expand(open:boolean) {
    detail.hidden = !open
    toggle.setAttribute('aria-expanded',String(open))
    if (open) toggle.focus({preventScroll:true})
    else warning = ''
  }

  function route(target:Destination, from:string, chance?:number) {
    const {name,mapName,x,y} = target
    const place = mapName + ' (' + x + ', ' + y + ')'
    const go = button('走向','走向' + name,() => {
      const {mapId,trackedRecipeId} = game.snapshot()
      if (blocked() || trackedRecipeId !== current) return
      const command = guideCommand(game.world,mapId,target)
      if (command && game.dispatch(command).ok) expand(false)
      else warning = '現在無法出發'
    })
    if (!sameSpace(game.world,from,target.mapId)) {
      go.disabled = true
      go.textContent = '須經入口'
      go.title = '請先通過地城或建築的出入口，再走向目標'
    }
    const label = chance === undefined ? name : name + ' · ' + Number((chance*100).toFixed(2)) + '%'
    return el('div',{class:'smith-route'},el('div',{},label,el('small',{},place)),go)
  }

  function build(recipe:Recipe, from:string) {
    list.replaceChildren()
    jumps.replaceChildren()
    function section(title:string) {
      const heading = el('strong',{},title)
      const jump = button(title,'查看' + title,() => { list.scrollTop = heading.offsetTop })
      jumps.append(jump)
      list.append(heading)
      return jump
    }
    amounts = recipe.materials.map(({itemId}) => {
      const amount = section(items[itemId].name)
      list.append(...materialSources(itemId).map(source => route(source,from,source.chance)))
      return amount
    })
    section('工坊')
    list.append(...workshops.map(shop => route(shop,from)))
    list.append(el('small',{},'標示重生點與基礎掉率。戶外可跨區步行，地城與建築需經入口。'))
    list.scrollTop = 0
    last = ''
  }

  function sync() {
    requestAnimationFrame(sync)
    const {trackedRecipeId:id,inventory,mapId,spaceId} = game.snapshot()
    if (!id) {
      if (current) box.remove()
      current = undefined
      return
    }
    const recipe = recipeOf(id)
    if (!recipe) return
    if (id !== current || space !== (spaceId ?? mapId)) {
      current = id
      space = spaceId ?? mapId
      expand(false)
      build(recipe,mapId)
      root.append(box)
    }
    const counts = recipe.materials.map(m => countMaterial(inventory.pack,m.itemId))
    const next = [inventory.gold,inventory.capacity,inventory.weight,...counts,warning].join('/')
    if (last === next) return
    last = next
    const {gathered,required} = progress(recipe,counts)
    toggle.textContent = '製作 · ' + items[recipe.itemId].name + '　' + gathered + '/' + required
    toggle.style.setProperty('--gathered',100*gathered/required + '%')
    recipe.materials.forEach(({itemId,quantity},i) => {
      amounts[i].textContent = items[itemId].name + ' ' + counts[i] + '/' + quantity
      amounts[i].classList.toggle('collected',counts[i]>=quantity)
    })
    const plan = previewCraft(inventory,id)
    const hint = plan.ok ? '可製作' : plan.reason === 'overweight' ? '成品超重' :
      inventory.gold < recipe.fee ? '差 ' + (recipe.fee-inventory.gold) + ' 金' : '收集中'
    status.textContent = warning || ('工錢 ' + recipe.fee + ' 金 · ' + hint)
  }
  sync()
}
