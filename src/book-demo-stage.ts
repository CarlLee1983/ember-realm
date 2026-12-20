import { bookImage } from './book-image'
import { drawFlightArrow } from './render/flight-arrow'
import { drawFrame } from './book-demo-frames'
import type { BookDemo, DemoFrame } from './book-demo'
import './book-demo-stage.css'

/** 示範使用獨立計時器。只解碼已選條目使用的圖，取消後即使網路回應也不重啟。 */
export function openDemo(root:HTMLElement, name:string, demo:BookDemo, stop:()=>void) {
  const panel=document.createElement('section')
  panel.className='motion-preview demo-preview'
  panel.setAttribute('aria-label',name+'動態示範')
  panel.innerHTML=`
    <div class="scene-title"><strong></strong><span role="status">準備中</span></div>
    <div class="scene-floor">
      <canvas width="1120" height="640" role="img" hidden></canvas>
      <p class="demo-note">效果示意，時間已縮放，不影響角色與物品</p>
    </div>
    <div class="motion-controls">
      <button class="cancel">取消預覽</button>
      <span class="demo-steps" aria-hidden="true"><i></i><i></i><i></i></span>
      <button class="repeat" disabled>重播示範</button>
    </div>`
  const canvas=panel.querySelector('canvas')!
  const ctx=canvas.getContext('2d')!
  const caption=panel.querySelector<HTMLElement>('[role=status]')!
  const note=panel.querySelector<HTMLElement>('.demo-note')!
  const close=panel.querySelector<HTMLButtonElement>('.cancel')!
  const next=panel.querySelector<HTMLButtonElement>('.repeat')!
  panel.querySelector('strong')!.textContent=name
  panel.querySelector('.scene-floor')!.classList.toggle('village',demo.background==='town')
  const indicators=panel.querySelectorAll('.demo-steps i')
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
  const gallery=root.querySelector<HTMLElement>(':scope > section')!
  gallery.inert=true
  root.insertBefore(panel,gallery)
  close.onclick=stop
  close.focus()
  const bank=new Map<string,HTMLImageElement>()
  let raf=0, moment=-1, now=0
  const art:DemoFrame['art']=(key,x,y,size,options={})=>{
    const image=bank.get(key)
    if(!image)throw Error('示範未列明圖像 '+key)
    const factor=size/Math.max(image.naturalHeight,image.naturalWidth)
    const w=image.naturalWidth*factor,h=image.naturalHeight*factor
    ctx.save()
    ctx.translate(x,y)
    if(options.angle)ctx.rotate(options.angle)
    if(options.flip)ctx.scale(-1,1)
    ctx.globalAlpha*=Math.min(1,Math.max(0,options.opacity??1))
    if(key.startsWith('frames-hd/') || key.startsWith('frames/'))drawFrame(ctx,image,size,options.frame,
      key==='frames-hd/forms/knell-knight'?{now,reduced:reduced.matches,swingMs:options.swingMs}:undefined)
    else ctx.drawImage(image,-w/2,-h/2,w,h)
    ctx.restore()
  }
  const arrow:DemoFrame['arrow']=(x,y,length,angle,cinder,opacity=1)=>{
    ctx.save()
    ctx.translate(x,y)
    ctx.rotate(angle)
    ctx.globalAlpha*=opacity
    drawFlightArrow(ctx,length,cinder)
    ctx.restore()
  }
  const shadow:DemoFrame['shadow']=(x,y,width)=>{
    ctx.save()
    const r=width/2
    ctx.translate(x,y)
    ctx.scale(1,.25)
    const paint=ctx.createRadialGradient(0,0,0,0,0,r)
    paint.addColorStop(0,'#0f0802c0')
    paint.addColorStop(.6,'#100a0866')
    paint.addColorStop(1,'#11090400')
    ctx.fillStyle=paint
    ctx.fillRect(-r,-r,width,width)
    ctx.restore()
  }
  function paint(t:number, phase:number) {
    now=t*demo.durationMs
    if(moment!==phase){
      moment=phase
      caption.textContent=demo.captions[phase]
      canvas.dataset.moment=String(phase+1)
      canvas.setAttribute('aria-label',name+'，'+caption.textContent)
      indicators.forEach((el,i)=>el.classList.toggle('lit',i===phase))
    }
    ctx.setTransform(2,0,0,2,0,0)
    ctx.clearRect(0,0,560,320)
    ctx.save()
    try{demo.draw({ctx,t,art,shadow,arrow})}finally{ctx.restore()}
  }
  function play(){
    cancelAnimationFrame(raf)
    const [a,b,c]=demo.moments
    if(reduced.matches){
      const phase=(moment+1)%3
      paint(demo.moments[phase],phase)
      next.textContent=phase===2?'重播示範':'下一個畫面'
      return
    }
    let time=0, last=performance.now()
    paint(0,0)
    function tick(now:number){
      if(!panel.isConnected)return
      time+=Math.min(64,Math.max(0,now-last))
      last=now
      const t=Math.min(time/demo.durationMs,1)
      paint(t,t<(a+b)/2?0:t<(b+c)/2?1:2)
      if(t<1)raf=requestAnimationFrame(tick)
    }
    raf=requestAnimationFrame(tick)
  }
  let originalSize=false
  async function load(key:string){
    const original='/'+key.replace(/^motion\//,'illustrations/').replace(/^frames-hd\//,'frames/')+'.png'
    const {image,fallback}=await bookImage(original,panel)
    if(fallback)originalSize=true
    if(panel.isConnected)bank.set(key,image)
  }
  reduced.addEventListener('change',stop)
  Promise.all([...new Set(demo.assets)].map(load)).then(()=>{
    if(!panel.isConnected)return
    if(originalSize)note.textContent='部分高解析圖無法載入，使用原尺寸圖示範'
    canvas.hidden=false
    next.disabled=false
    next.onclick=play
    play()
  }).catch(()=>{
    if(!panel.isConnected)return
    caption.textContent='示範載入失敗'
    note.textContent='請取消預覽後再開啟一次'
    next.disabled=true
  })
  return ()=>{
    cancelAnimationFrame(raf)
    reduced.removeEventListener('change',stop)
    panel.remove()
    gallery.inert=false
    bank.clear()
    canvas.width=canvas.height=0
  }
}
