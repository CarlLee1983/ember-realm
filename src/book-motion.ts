import { monsterTexture } from './render/art'
import { bookImage } from './book-image'
import { classArtId, type Gender } from './data/appearance'
import { classes } from './data/classes'
import { companionKinds } from './data/companions'
import { forms } from './data/forms'
import { huntId, huntKinds } from './data/hunts'
import { items } from './data/items'
import { weaponTypes } from './data/weapons'
import { hoverFrame } from './render/creature-motion'
import { gaitOf } from './render/creature-gaits'
import { fullFrameIndex, fullFrameKey, fullFrameRegion } from './render/full-frames'
import { flightMs, type Flight } from './render/projectile'
import { knellFrame } from './render/knell-motion'
import { attackMs, contactMs, releaseMs } from './render/frame-clock'
import { hitArt } from './render/melee-fx'
import type { Entry } from './bestiary-data'
import type { DemoFactory } from './book-demo'
import { drawCell } from './book-demo-frames'
import { drawFlightArrow } from './render/flight-arrow'
import { openDemo } from './book-demo-stage'
import './book-motion.css'

const gaits = {wing:'飛行',crawl:'爬行',hop:'跳躍',run:'奔跑',stomp:'重步',float:'漂浮',walk:'步行',draw:'步行'}
const idleMs = 1100
const walkMs = 1800
const attackStart = idleMs + walkMs
const slow = 4
const finish = attackStart + attackMs * slow
const url = (texture:string) => '/' + texture + '.png'

// 步態只決定位移。普攻依當前身分的射程，雙武器形態則沿用野外獵物的選擇。
function previewFlight(kind:string,id:string,weapon:string|null): Flight | undefined {
  switch (kind) {
    case 'monster': return (huntKinds[id].range ?? 1) > 1 ? 'arrow' : undefined
    case 'companion': return (companionKinds[id].range ?? 1) > 1 ? 'arrow' : undefined
    case 'form': {
      const weapons = forms[id].weaponClasses
      if (weapons.length === 1) return weapons[0] === 'ranged' ? 'arrow' : undefined
      return (huntKinds[huntId(id)].range ?? 1) > 1 ? 'arrow' : undefined
    }
    case 'class': {
      if (id === 'flamespeaker') return 'spell'
      return weapon && weaponTypes[weapon].damageClass === 'ranged' ? 'arrow' : undefined
    }
  }
}

export function previewMotion(kind:string,id:string,gender?:Gender) {
  const resident = kind === 'npc'
  const gait = gaitOf(id) ?? (id === 'ashhunter' || id === 'flamespeaker' ? 'draw' : 'walk')
  const folder = kind === 'class' ? 'classes' : kind + 's'
  const rest = kind === 'monster' ? monsterTexture(id) : 'illustrations/' + folder + '/' + (kind === 'class' ? classArtId(id,gender) : id)
  const atlas = fullFrameKey(rest)
  const weapon = id === 'warden' ? 'one-handed-blade' : kind === 'class'
    ? classes[id].starterKit.equipped?.map(key => items[key].weaponType).find(Boolean) ?? null : null
  const flight = previewFlight(kind,id,weapon)
  const effect = resident ? 'illustrations/ui/message' : flight ? 'illustrations/effects/' + (flight === 'spell' ? 'bolt' : 'arrow')
    : hitArt
  return {resident,gait,atlas,flight,effect}
}

// 圖鑑只調整演示時間與鏡頭內的位置，姿態、步伐和出手紋理由實戰的取樣器決定。
export function bookMotion(root:HTMLElement) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  let dispose: (() => void) | undefined
  function cancel(restore = false) {
    if (!dispose) return false
    const opener = root.querySelector<HTMLButtonElement>('.motion-open')
    dispose()
    dispose = undefined
    if (restore) opener?.focus()
    return true
  }

  function launch(kind:string,id:string,name:string,gender?:Gender,focus = true) {
    cancel()
    const {resident,gait,atlas,flight,effect} = previewMotion(kind,id,gender)
    const knell = atlas === 'frames/forms/knell-knight'
    const arrow = flight === 'arrow'
    const panel = document.createElement('section')
    panel.className = 'motion-preview'
    panel.setAttribute('aria-label',name + '動作預覽')
    panel.innerHTML = `
      <div class="scene-title"><strong>${name}</strong><span role="status">準備中</span></div>
      <div class="scene-floor">
        <span class="source-note" role="status" hidden>高解析圖載入失敗，缺圖改用原版</span>
        ${resident ? '' : '<span class="speed-note">出手為慢動作示意，實戰速度另計</span>'}
        <div class="performer">
          <div class="ground-shadow"></div>
          <canvas class="subject" role="img" aria-label="${name}" hidden></canvas>
          ${arrow ? '<canvas class="accent" width="138" height="138" aria-hidden="true" hidden></canvas>' : '<img class="accent" alt="" hidden>'}
        </div>
      </div>
      <div class="motion-controls"><button class="cancel">取消預覽</button>
        <button class="repeat" disabled>重播動作</button></div>`
    const stage = panel.querySelector<HTMLElement>('.scene-floor')!
    const base = panel.querySelector<HTMLElement>('.performer')!
    const canvas = base.querySelector('canvas')!
    const ctx = canvas.getContext('2d')
    let sheet: HTMLImageElement
    let fx = panel.querySelector<HTMLImageElement|HTMLCanvasElement>('.accent')!
    const caption = panel.querySelector<HTMLElement>('.scene-title [role=status]')!
    const fallback = panel.querySelector<HTMLElement>('.source-note')!
    const repeat = panel.querySelector<HTMLButtonElement>('.repeat')!
    const close = panel.querySelector<HTMLButtonElement>('.cancel')!
    stage.classList.toggle('village',resident)
    fx.classList.toggle('contact',!resident && !flight)
    const slot = root.querySelector<HTMLElement>(':scope > section')!
    slot.inert = true
    root.insertBefore(panel,slot)
    close.onclick = () => cancel(true)
    if (focus) close.focus()
    let raf = 0
    let step = 0
    const poses = [0, idleMs + 700, attackStart + slow * contactMs]
    let previous = -1

    function display(ms:number,still:boolean) {
      const moving = ms >= idleMs && ms < attackStart
      const elapsed = (ms - attackStart) / slow
      const striking = elapsed >= 0 && elapsed < attackMs
      const distance = Math.max(0,Math.min(3,(ms - idleMs) * 3 / walkMs))
      const walked = moving ? Math.max(0.001,distance) : 0
      if (ctx) {
        const index = ms < idleMs && !still ? hoverFrame(id,ms,0,false)
          : knell && striking ? knellFrame(elapsed-contactMs)
          : fullFrameIndex(gait,walked,striking ? elapsed : undefined,flight ?? 'melee')
        if (index !== previous || knell) {
          const {width,height} = canvas
          ctx.clearRect(0,0,width,height)
          drawCell(ctx,sheet,index,width,height,knell ? {now:ms,reduced:still,swingMs:striking ? elapsed-contactMs : undefined} : undefined)
          previous = index
        }
      }
      const phase = ms >= finish ? '演示結束' : ms < idleMs ? '待機' : moving ? gaits[gait] : resident ? '招呼' : '出手'
      if (caption.textContent !== phase) caption.textContent = phase
      base.style.left = still ? '52%' : (67 - 6 * distance) + '%'
      const release = flight ? releaseMs : contactMs
      const p = (elapsed - release) / (flight ? flightMs : 190)
      fx.hidden = p < 0 || p >= 1 || ms >= finish
      if (!fx.hidden) {
        fx.style.opacity = still || resident ? '1' : String(Math.sin(p*Math.PI))
        fx.style.transform = resident ? 'translate(10%, -100%)' : flight ? 'translateX(' + (-p*170) + '%) rotate(' + (arrow ? 180 : 220) + 'deg)' : 'none'
      }
    }
    function play() {
      cancelAnimationFrame(raf)
      let time = 0
      let last = performance.now()
      if (reduced.matches) {
        display(poses[step],true)
        step = (step + 1) % poses.length
        repeat.textContent = step ? '下一個姿勢' : '重播動作'
        return
      }
      display(0,false)
      function tick(now:number) {
        // 掉幀時延長預覽，避免跨過短暫的收刀、拉弓姿勢。
        time += Math.min(64, Math.max(0,now-last))
        last = now
        display(time,false)
        if (time < finish) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }

    // 只預讀目前身分的動作。先解碼再起跑，避免第一次切姿勢時只看到空白。
    async function prepare() {
      if (!ctx || !atlas) throw Error('無動作圖')
      // 保留 46% 的飛行方框和位移，框內的箭只佔角色整格寬的五分之一。
      if (fx instanceof HTMLCanvasElement) {
        const arrowCtx=fx.getContext('2d')!
        arrowCtx.translate(fx.width/2,fx.height/2)
        drawFlightArrow(arrowCtx,100)
      }
      const [frames, accent] = await Promise.all([
        bookImage(url(atlas),panel),
        fx instanceof HTMLImageElement ? bookImage(url(effect),panel) : undefined,
      ])
      if (!panel.isConnected) return
      sheet = frames.image
      fallback.hidden = !(frames.fallback || accent?.fallback)
      if (accent) {
        accent.image.alt = ''
        accent.image.className = fx.className
        accent.image.hidden = true
        fx.replaceWith(accent.image)
        fx = accent.image
      }
      const {width,height,originX,originY} = fullFrameRegion(sheet,0)
      canvas.width = width
      canvas.height = height
      canvas.style.transform = 'translate(' + (-100 * originX / width) + '%, ' + (-100 * originY / height) + '%)'
    }
    const stop = () => cancel(true)
    reduced.addEventListener('change',stop)
    dispose = () => {
      cancelAnimationFrame(raf)
      reduced.removeEventListener('change',stop)
      panel.remove()
      slot.inert = false
    }
    prepare().then(() => {
      if (!panel.isConnected) return
      canvas.hidden = false
      repeat.disabled = false
      repeat.onclick = play
      play()
    }).catch(() => { if (panel.isConnected) caption.textContent = '圖片載入失敗，請重新開啟預覽' })
  }

  function addButton(article:HTMLElement,label:string,click:()=>void){
    const opener = document.createElement('button')
    opener.className = 'motion-open'
    opener.textContent = label
    opener.onclick = click
    article.querySelector('.origin')!.append(opener)
  }
  function offer(article:HTMLElement,kind:string,id:string,name:string,gender?:Gender) {
    addButton(article,'看動作',()=>launch(kind,id,name,gender))
    return (next:Gender) => {
      gender = next
      if (dispose) launch(kind,id,name,gender,false)
    }
  }
  function offerDemo(article:HTMLElement,entry:Entry,make:DemoFactory){
    addButton(article,'看示範',()=>{
      cancel()
      dispose=openDemo(root,entry.name,make(entry),()=>cancel(true))
    })
  }
  return {offer,offerDemo,cancel}
}
