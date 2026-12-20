import { drawKnellLight } from './render/knell-light'
import { gaitOf } from './render/creature-gaits'
import { fullFrameIndex, fullFrameKey, fullFrameRegion } from './render/full-frames'
import { attackMs } from './render/frame-clock'

export function sheet(path:string,weapon?:string) {
  const id=path.split('/')[1]
  const look=weapon ? {id,weapon,shield:weapon==='one-handed-blade',ember:false} : undefined
  const key=fullFrameKey('illustrations/'+path,look)
  if(!key)throw Error('示範無角色圖集 '+path)
  return key==='frames/'+path ? key.replace('frames/','frames-hd/') : key
}

export function stride(key:string,progress:number) {
  const gait=gaitOf(key.split('/').at(-1)!) ?? 'walk'
  return fullFrameIndex(gait,progress>0 && progress<1 ? progress*3 : 0)
}

export function strike(t:number,start:number,end:number,kind:'melee'|'arrow'|'spell'='melee') {
  return fullFrameIndex('walk',0,attackMs*(t-start)/(end-start),kind)
}

// 保持教學圖的 96 像素方框與腳點，畫整格，讓伸出的武器落在留白處。
export function drawFrame(ctx:CanvasRenderingContext2D,image:HTMLImageElement,size:number,index=8,light?:{now:number;reduced:boolean;swingMs?:number}) {
  const {width,height,originX,originY}=fullFrameRegion(image,index)
  const scale=size/96
  ctx.translate(-160*scale*originX/width,(46-144*originY/height)*scale)
  drawCell(ctx,image,index,160*scale,144*scale,light)
}

export function drawCell(ctx:CanvasRenderingContext2D,image:HTMLImageElement,index:number,w:number,h:number,light?:{now:number;reduced:boolean;swingMs?:number}) {
  const {x,y,width,height}=fullFrameRegion(image,index)
  const frame=light && {...light,index,width:w,height:h,rear:false}
  if(frame)drawKnellLight(ctx,{...frame,layer:'back'})
  ctx.drawImage(image,x,y,width,height,0,0,w,h)
  if(frame)drawKnellLight(ctx,{...frame,layer:'front'})
}
