import { statusDemo } from './book-status-demo'
import { effectDemo } from './book-spell-demo'
import { expect, it } from 'vitest'
import { itemDemo } from './book-item-demo'

function preview(id:string,t:number) {
  const demo=itemDemo({id,name:id,group:'items',subtitle:'',lines:[]})
  const noop=()=>{}
  const ctx={save:noop,restore:noop,beginPath:noop,ellipse:noop,fill:noop,stroke:noop} as unknown as CanvasRenderingContext2D
  let frame:number|undefined, arrow:number|undefined, hit=0
  demo.draw({ctx,t,shadow:noop,arrow(x){arrow=x},art(key,x,_y,_size,options){
    if(options?.frame!==undefined)frame=options.frame
    if(key==='illustrations/effects/hit')hit=options?.opacity??1
  }})
  return {frame,arrow,hit}
}

it('鍛鐵長劍下劈進入接觸幀時立即亮起命中火花',()=>{
  expect(preview('iron-sword',.475)).toMatchObject({frame:12,hit:0})
  expect(preview('iron-sword',.476)).toMatchObject({frame:13,hit:1})
})

it('短弓放弦時箭矢出現，到達目標才亮起火花',()=>{
  expect(preview('ash-bow',.374)).toMatchObject({frame:12,arrow:undefined,hit:0})
  const released=preview('ash-bow',.375)
  expect(released.frame).toBe(13)
  expect(released.arrow).toBeDefined()
  expect(preview('ash-bow',.67).hit).toBe(0)
  expect(preview('ash-bow',.68)).toMatchObject({arrow:424,hit:1})
})

it('四階卷軸和變身狀態使用與喪鐘刀光相同的全身圖集',()=>{
  const entry={name:'',group:'',subtitle:'',lines:[]}
  for(const demo of [itemDemo({...entry,id:'transform-scroll-4'}),statusDemo({...entry,id:'form'}),effectDemo({...entry,id:'slash-knell'})]){
    expect(demo.assets).toContain('frames-hd/forms/knell-knight')
  }
})
