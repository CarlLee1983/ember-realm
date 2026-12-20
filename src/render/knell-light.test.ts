import { expect, it, vi } from 'vitest'
import { drawKnellLight } from './knell-light'
import type Phaser from 'phaser'
import * as frames from './full-frames'
import { ActorSprite } from './actor-sprite'

// 無 DOM 的姿勢測試不建立地面畫布。投影和對位由 ground-shadow.spec.ts 驗證。
vi.mock('./actor-shadow', () => ({ createActorShadow: () => ({ update() {}, report() {} }) }))

function render(index: number, rear: boolean, layer: 'front' | 'back', reduced = false, now = 0, swingMs?:number|null) {
  const ends: number[][] = [], lights: number[][] = []
  const gradients: number[][] = [], curves: number[][] = []
  const strokes: number[][] = [], curls: number[][] = [], stops: string[] = []
  const gradient = () => ({ addColorStop(offset:number,color:string) { stops.push(offset+color) } })
  const ctx = {
    globalAlpha: 1, globalCompositeOperation: 'source-over',
    save() {}, restore() {}, scale() {}, beginPath() {}, fillRect() {}, fill() {}, closePath() {},
    createLinearGradient(...args:number[]) { gradients.push(args); return gradient() },
    createRadialGradient(x:number, y:number) { lights.push([x,y]); return gradient() },
    moveTo() {}, lineTo(x:number,y:number) { ends.push([x,y]) }, lineWidth: 1, stroke() { strokes.push([this.lineWidth,this.globalAlpha]) },
    bezierCurveTo(...args:number[]) { curls.push(args) },
    quadraticCurveTo(...args:number[]) { curves.push(args); ends.push(args.slice(2)) },
  }
  drawKnellLight(ctx as unknown as CanvasRenderingContext2D, {index,rear,layer,reduced,now,swingMs,width:320,height:288})
  return {ends,lights,gradients,curves,strokes,curls,stops,alpha:ctx.globalAlpha}
}

it('待機的劍光止於原畫劍尖，背面沒有眼光', () => {
  const front = render(8,false,'front'), rear = render(8,true,'front')
  expect(front.ends).toContainEqual([68,231])
  expect(rear.ends).toContainEqual([71,221])
  expect(front.lights).toContainEqual([143,117])
  expect(rear.lights).not.toContainEqual([143,117])
})

it('待機劍身有縱向亮度變化，劍尖無光球，頭盔有金屬微光', () => {
  for (const rear of [false,true]) {
    const front = render(8,rear,'front')
    const tip = rear ? [71,221] : [68,231]
    expect(front.gradients.some(g => g[2] === tip[0] && g[3] === tip[1])).toBe(true)
    expect(render(8,rear,'back').lights).not.toContainEqual(tip)
    expect(front.lights).toContainEqual(rear ? [144,90] : [142,107])
  }
})

it('過頂劈砍的火光沿高舉與落下的可見刃口，翻身時不越過手套', () => {
  for (const [rear, high, low] of [
    [false, [130,89,187,57], [93,202,40,230]],
    [true, [156,84,209,65], [100,191,46,212]],
  ] as const) {
    expect(render(11,rear,'front').gradients).toContainEqual(high)
    expect(render(14,rear,'front').gradients).toContainEqual(low)
  }
})

it('高舉到收勢才有劍尾，減少動態時保留靜光', () => {
  for (const rear of [false,true]) {
    for (let i=0;i<18;i++) {
      const back = render(i,rear,'back')
      const still = render(i,rear,'back',true)
      const previousTip = i ? render(i-1,rear,'back',true).gradients[0]?.slice(2) : undefined
      const hasTail = (gradients:number[][]) => gradients.some(([x,y]) => x === previousTip?.[0] && y === previousTip[1])
      expect(hasTail(back.gradients)).toBe(i >= 11 && i <= 14)
      expect(hasTail(still.gradients)).toBe(false)
      expect(still).toEqual(render(i,rear,'back',true,800))
      expect(render(i,rear,'front',true).lights.length).toBeGreaterThan(0)
    }
  }
})

it('裂燼背面跨步時只照亮手套與腿甲外露出的短刃', () => {
  expect(render(1,true,'back').gradients).toEqual([[122,151,79,187]])
  expect(render(4,true,'back').gradients).toEqual([[132,160,100,192]])
})

it('短刃背光收窄，跨步時不在腿旁形成圓光斑', () => {
  const {curves} = render(3,true,'back')
  // 取每條二次曲線中點，量相對於兩端連線的光暈半徑。
  expect(curves.length).toBeGreaterThan(0)
  for (const [cx,cy] of curves) {
    const radius = Math.hypot(cx - 111.5, cy - 174.5) / 2
    expect(radius).toBeLessThan(8)
  }
})

it('獵物用備援圖時兩層光仍貼合腳點與翻面，換身後回收光層', () => {
  const sheet = vi.spyOn(frames,'fullFrameImage').mockReturnValue({width:640,height:576} as HTMLImageElement)
  const reaction = vi.spyOn(frames,'reactionImage').mockReturnValue(
    Object.assign({width:640,height:288} as HTMLImageElement,{sourceSheet:'reactions/forms/knell-knight-rear'}))
  const canvas = new Map<string, {width:number,height:number}>()
  const gradients: number[][] = []
  const context = new Proxy({}, {get: (_,key) => (...args:number[]) => {
    if (key === 'createLinearGradient') gradients.push(args)
    return {addColorStop(){}}
  }})
  const textures = {
    exists: () => true, remove: (key:string) => canvas.delete(key),
    createCanvas(key:string,width:number,height:number) {
      canvas.set(key,{width,height})
      return {key,canvas:{width,height},getContext:()=>context}
    },
  }
  function image(x:number,y:number,key:string) {
    return {
      scene:{textures,add:{image}}, texture:{key},flipX:false,displayWidth:0,originY:0,blend:'',
      setTexture(key:string){ this.texture = {key}; return this },
      setOrigin(_:number,v:number){ this.originY=v; return this },
      setScale(n:number){ this.displayWidth=(canvas.get(this.texture.key)?.width ?? 0)*n; return this },
      setDisplaySize(w:number){ this.displayWidth=w; return this },
      setFlipX(v:boolean){ this.flipX=v; return this },
      setBlendMode(v:string){ this.blend=v; return this },
      setAlpha(){return this}, once(_:string,fn:()=>void){this.destroy=fn}, destroy(){},
    }
  }
  type Sprite = ReturnType<typeof image>
  const list: Sprite[] = []
  const container = {
    list, addAt(child:Sprite,i:number){list.splice(i,0,child)}, add(child:Sprite){list.push(child)},
    getIndex(child:Sprite){return list.indexOf(child)}, setPosition(){return this}, setDepth(){return this},
  }
  const scene = {textures,add:{image,container(_:number,__:number,children:Sprite[]){list.push(...children);return container}}}
  try {
    const actor = new ActorSprite(scene as unknown as Phaser.Scene,'illustrations/forms/knell-knight',[],.5)
    actor.update(0,{x:0,y:0},0)
    actor.update(1,{x:1,y:-1},0)
    expect(list.map(child=>child.blend)).toEqual(['ADD','','ADD'])
    for (const sprite of list) expect(sprite).toMatchObject({flipX:true,displayWidth:80,originY:.875})
    sheet.mockReturnValue({width:1280,height:1152,sourceSheet:'frames-hd/forms/knell-knight-rear'} as unknown as HTMLImageElement)
    actor.update(2,{x:1,y:-1},0)
    expect(canvas.size).toBe(3)
    for (const sprite of list) expect(sprite).toMatchObject({flipX:true,displayWidth:80,originY:.875})
    const texturesBefore = [...canvas.keys()]
    actor.receiveImpact(3,110)
    for (const [now,blade] of [[3,[111,183,73,238]],[69,[100,194,69,239]],[153,[114,178,71,221]]] as const) {
      gradients.length = 0
      actor.update(now,{x:1,y:-1},0)
      expect([...canvas.keys()]).toEqual(texturesBefore)
      expect(gradients).toContainEqual(blade)
      expect(list).toHaveLength(3)
      for (const sprite of list) expect(sprite).toMatchObject({flipX:true,displayWidth:80,originY:.875})
    }
    actor.equipVisual('hero-warden','illustrations/classes/warden',{id:'warden',weapon:null,shield:false,ember:false})
    actor.update(154,{x:1,y:-1},0)
    expect(canvas.size).toBe(1)
  } finally { sheet.mockRestore(); reaction.mockRestore() }
})

it.each([
  [false,16,[102,191,65,244],[172,135],[169,107],[161,109]],
  [false,17,[99,196,64,245],[157,138],[116,132],[118,146]],
  [true,16,[111,183,73,238],[145,130],[173,99],null],
  [true,17,[100,194,69,239],[119,138],[114,126],null],
] as const)('受擊格背面 %s，光位 %i 的肩甲、頭盔與可見劍鋒對齊，無揮擊拖尾', (rear,index,blade,shoulder,crown,eye) => {
  const front = render(index,rear,'front')
  expect(front.gradients).toContainEqual(blade)
  expect(front.lights).toContainEqual(shoulder)
  expect(front.lights).toContainEqual(crown)
  if (eye) expect(front.lights).toContainEqual(eye)
  else expect(front.lights).toHaveLength(5)
  expect(render(index,rear,'back').gradients).toEqual([blade])
})

it('正面胸甲裂縫與背面披風領口分別跟隨待機和受擊偏移', () => {
  for (const [index,x,y,bx,by] of [[8,142,145,163,116],[16,145,136,172,122],[17,134,162,142,128]]) {
    const front = render(index,false,'front',true)
    const rear = render(index,true,'front',true)
    expect(front.lights).toContainEqual([x,y])
    expect(rear.lights).not.toContainEqual([x,y])
    expect(rear.ends).toContainEqual([bx,by])
  }
})

it('肩焰從頭盔兩側升起，隨時間流動，減少動態時只留固定甲光與劍光', () => {
  for (const rear of [false,true]) {
    const {curls} = render(8,rear,'back')
    expect(curls.some(([,,,,x,y]) => x<125 && y<97)).toBe(true)
    expect(curls.some(([,,,,x,y]) => x>177 && y<90)).toBe(true)
    expect(render(8,rear,'back',false,400).curls).not.toEqual(curls)
    expect(render(8,rear,'back').curls).toEqual(curls)
    for (let i=0;i<18;i++) {
      expect(render(i,rear,'back',true).curls).toHaveLength(0)
      expect(render(i,rear,'front',true)).toEqual(render(i,rear,'front',true,800))
    }
  }
})

it('劈砍劍弧有寬火光和亮邊，落刃最強，收勢時減弱', () => {
  for (const rear of [false,true]) {
    const intensity = (index:number) => render(index,rear,'back').strokes
      .reduce((sum,[width,opacity]) => sum+width*opacity,0)
    expect(intensity(12)).toBeGreaterThan(5)
    expect(intensity(12)).toBeGreaterThan(intensity(11))
    expect(intensity(12)).toBeGreaterThan(intensity(13))
    expect(intensity(13)).toBeGreaterThan(intensity(14))
    expect(intensity(15)).toBe(0)
  }
})

it('正面熔光沿胸甲裂紋移動，但光源不會滑出甲片', () => {
  const idle = render(8,false,'front')
  const later = render(8,false,'front',false,450)
  expect(later.stops).not.toEqual(idle.stops)
  expect(later.lights).toEqual(idle.lights)
})

it.each([
  [false,[187,57],[81,83],[27,175]],
  [true,[209,65],[72,77],[50,166]],
] as const)('背面 %s 的前景劍弧由高舉繞過頭頂，穿過第 12 格劍尖到命中點，隨後熄滅', (rear,high,mid,hit) => {
  const arc = (index:number,ms:number,reduced=false) => render(index,rear,'front',reduced,1000,ms)
  const contact = arc(13,0)
  expect(contact.gradients).toContainEqual([...high,...hit])
  expect(contact.ends).toContainEqual(mid)
  expect(contact.ends).toContainEqual(hit)
  const lead = (ms:number) => arc(12,ms).gradients.find(g => g[0]===high[0] && g[1]===high[1])!
  expect(lead(-45).slice(2)).toEqual(mid)
  expect(lead(-25).slice(2)).toEqual(mid)
  expect(lead(-5).slice(2)).toEqual(mid)
  expect(arc(12,-25).stops).not.toEqual(arc(12,-5).stops)
  expect(arc(11,-65).gradients.some(([x,y]) => x===high[0] && y===high[1])).toBe(false)
  expect(arc(12,-5).ends.every(([x,y]) => x>=mid[0]-16 || y>hit[1])).toBe(true)
  expect(render(13,rear,'front',false,1000,null).gradients).not.toContainEqual([...high,...hit])
  expect(arc(13,0,true).gradients).not.toContainEqual([...high,...hit])
  expect(arc(14,105).gradients).not.toContainEqual([...high,...hit])
})
