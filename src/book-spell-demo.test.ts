import { expect, it } from 'vitest'
import { effectDemo, skillDemo } from './book-spell-demo'
import type { DemoFactory } from './book-demo'

function preview(factory:DemoFactory,id:string,t:number){
  const demo=factory({id,name:id,group:'',lines:[],subtitle:''})
  let frame:number|undefined
  const hits:number[]=[], flights:number[]=[]
  const arrows:{length:number,angle:number,cinder:boolean}[]=[]
  demo.draw({arrow(x,_y,length,angle,cinder=false){
    flights.push(x)
    arrows.push({length,angle,cinder})
  },t,ctx:{} as CanvasRenderingContext2D,shadow(){},art(key,x,_y,_size,options){
    if(options?.opacity===0)return
    if(options?.flip)frame=options.frame
    if(key==='illustrations/effects/hit')hits.push(x)
    if(key.endsWith('/'+id))flights.push(x)
  }})
  return {frame,hits,flights,arrows}
}

it.each(['slash-steel','slash-knell','hit'])('%s 火花從接觸幀開始',id=>{
  expect(preview(effectDemo,id,.479)).toMatchObject({frame:12,hits:[]})
  const contact=preview(effectDemo,id,.481)
  expect(contact.frame).toBe(13)
  expect(contact.hits).toHaveLength(1)
})

it('三連刃每一斬各有一次揮刃與命中',()=>{
  for(const t of [.396,.521,.646]){
    expect(preview(skillDemo,'triple-edge',t-.002)).toMatchObject({frame:12,hits:[]})
    const contact=preview(skillDemo,'triple-edge',t)
    expect(contact.frame).toBe(13)
    expect(contact.hits).toHaveLength(1)
    expect(contact.flights).toHaveLength(1)
    expect(preview(skillDemo,'triple-edge',t+.08).hits).toHaveLength(0)
  }
})

it.each(['arrow','bolt'])('%s 在放弦幀飛出，抵達時才命中',id=>{
  expect(preview(effectDemo,id,.273)).toMatchObject({frame:12,flights:[]})
  const shot=preview(effectDemo,id,.274)
  expect(shot.frame).toBe(13)
  expect(shot.flights[0]).toBeCloseTo(161,1)
  expect(preview(effectDemo,id,.689).hits).toHaveLength(0)
  expect(preview(effectDemo,id,.69).hits).toHaveLength(1)
})

it('多重射擊每次放弦各飛出一支箭，分別抵達',()=>{
  for(const t of [.151,.276,.401]){
    const shot=preview(skillDemo,'multishot',t)
    expect(shot.frame).toBe(13)
    expect(shot.flights.at(-1)).toBeCloseTo(161,1)
    expect(preview(skillDemo,'multishot',t+.25).hits).toHaveLength(1)
    expect(preview(skillDemo,'multishot',t+.34).hits).toHaveLength(0)
  }
})

it('穿透箭沿途先後命中兩個目標',()=>{
  expect(preview(skillDemo,'pierce-shot',.4).hits).toHaveLength(0)
  const midway=preview(skillDemo,'pierce-shot',.5)
  expect(midway.flights[0]).toBeGreaterThan(315)
  expect(midway.flights[0]).toBeLessThan(466)
  expect(midway.hits).toEqual([285])
  expect(preview(skillDemo,'pierce-shot',.69).hits).toEqual([285,436])
})

it.each([['counter',.55],['absorb',.449]] as const)('%s 在對應攻擊接觸時亮起',(id,t)=>{
  expect(preview(effectDemo,id,t-.002).flights).toHaveLength(0)
  expect(preview(effectDemo,id,t+.002).flights).toHaveLength(1)
})

it.each(['boss-fall','level-up'])('%s 最後一擊命中前不出現火花',id=>{
  expect(preview(effectDemo,id,.34).hits).toHaveLength(0)
  expect(preview(effectDemo,id,.343).hits).toHaveLength(1)
})

it('多重射擊手動三幕依序顯示瞄準、第三箭放弦與最後一箭命中',()=>{
  const demo=skillDemo({id:'multishot',name:'多重射擊',group:'',subtitle:'',lines:[]})
  const [aim,release,impact]=demo.moments.map(t=>preview(skillDemo,'multishot',t))
  expect(impact.flights).toEqual([])
  expect(impact.hits).toHaveLength(1)
  expect(aim).toMatchObject({frame:12,flights:[],hits:[]})
  expect(release.frame).toBe(13)
  expect(release.flights).toHaveLength(2)
  expect(release.hits).toHaveLength(1)
})

it.each(['precise-shot','multishot','pierce-shot','cinder-arrow'])('%s 飛行中的細箭對準目標，僅滯燼箭附火',id=>{
  const {arrows}=preview(skillDemo,id,.42)
  expect(arrows.length).toBeGreaterThan(0)
  for(const arrow of arrows){
    expect(arrow.length).toBeCloseTo(49,0)
    expect(arrow.angle).toBeCloseTo(Math.atan2(16,id==='pierce-shot'?313:262))
    expect(arrow.cinder).toBe(id==='cinder-arrow')
  }
})

it('火球仍使用原法術圖，箭矢示範不載入靜態箭圖',()=>{
  expect(preview(effectDemo,'bolt',.42).arrows).toEqual([])
  expect(preview(effectDemo,'arrow',.42).arrows).toHaveLength(1)
  expect(effectDemo({id:'arrow',name:'',group:'',lines:[],subtitle:''}).assets).not.toContain('illustrations/effects/arrow')
})
