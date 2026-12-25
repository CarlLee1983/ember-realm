import { expect, it } from 'vitest'
import { portalAt } from '../../core/map'
import { planGuide } from '../../core/guide'
import { physicalMap, toWorld, withOverland } from '../../core/overland'
import { huntWorld } from '../../data/hunts'
import { materialSources, workshops } from '../../smith-sources'
import { recipeOf, recipes } from '../../data/smith'
import { guideCommand, progress, trackerNavigation } from './smith-tracker'

const world = withOverland(huntWorld)
it('從鎮上步行至野外，在地格換成連續戶外格，不跨副本', () => {
  const beetle = materialSources('ash-shell')[0]
  expect(guideCommand(world,'town',beetle)).toEqual({type:'move',to:toWorld(world,beetle.mapId,{x:beetle.x,y:beetle.y}),guided:true})
  expect(guideCommand(world,'dungeon',beetle)).toBeNull()
  expect(guideCommand(huntWorld,'town',beetle)).toBeNull()
})
it('四地工坊限同一片區域走近交談，地城內不能直接回城', () => {
  expect(workshops.map(s => s.npcId)).toEqual(['hearth-smith','ferry-chandler','keep-armorer','port-merchant'])
  for (const shop of workshops) {
    const command = {type:'interact',npcId:shop.npcId,guided:true}
    expect(guideCommand(world,'field',shop)).toEqual(shop.mapId === 'port' ? null : command)
    expect(guideCommand(world,'port',shop)).toEqual(shop.mapId === 'port' ? command : null)
    expect(guideCommand(world,'crypt',shop)).toBeNull()
  }
})

it('單一材料超量不能補足另一項缺口', () => {
  const recipe = recipeOf('veil-fang')!
  expect(progress(recipe,[20,1])).toEqual({ gathered:4, required:5 })
  expect(progress(recipe,[3,2])).toEqual({ gathered:5, required:5 })
})

it('從爐火鎮能沿路走到所有標示可直達的戶外獵點，途中避開副本入口', () => {
  const map = physicalMap(world,'town')
  const materials = new Set(recipes.flatMap(recipe => recipe.materials.map(m => m.itemId)))
  for (const id of materials) {
    for (const target of materialSources(id)) {
      const command = guideCommand(world,'town',target)
      if (command?.type !== 'move') continue
      const guide = planGuide(world,{mapId:'town',at:map.spawn,level:1,foundStairs:[]},{mapId:target.mapId,at:{x:target.x,y:target.y}})
      expect(guide?.tiles.at(-1),target.name).toEqual(command.to)
      expect(guide?.tiles.some(tile => portalAt(map,tile))).toBe(false)
    }
  }
})

it('追蹤展開時保留正反巡覽，收合後放行遊戲換頁與背包快捷鍵', () => {
  expect(trackerNavigation('Tab',true)).toBe(true)
  expect(trackerNavigation('Tab',false)).toBe(false)
  for (const expanded of [false,true]) {
    for (const code of ['Enter','NumpadEnter','Space']) expect(trackerNavigation(code,expanded)).toBe(true)
    for (const code of ['Escape','KeyO','KeyI','Digit1']) expect(trackerNavigation(code,expanded)).toBe(false)
  }
})
