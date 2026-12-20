import { sheet, strike } from './book-demo-frames'
import type { BookDemo, DemoFrame } from './book-demo'

export const image = (key:string) => 'illustrations/' + key
export const fx = (id:string) => image('effects/' + id)
export const hero = (id:string) => sheet('classes/' + id)
export const wolf = sheet('monsters/ash-wolf')
export const boar = sheet('monsters/cinder-boar')
export const ally = sheet('companions/merc-hearth-blade')
export const knight = sheet('forms/knell-knight')

export function scene(assets:string[], captions:BookDemo['captions'], draw:BookDemo['draw'],
  background:BookDemo['background'] = 'meadow'):BookDemo {
  return { assets:[...new Set(assets)], captions, moments:[0.1,0.5,0.88], durationMs:3000, background, draw }
}

export function ease(t:number, start:number, end:number) {
  const p = Math.min(1, Math.max(0, (t-start)/(end-start)))
  return p*p*(3-2*p)
}

export function actor(f:DemoFrame, key:string, x:number, feet:number, size:number, flip=false, opacity=1, frame=8, swingMs?:number) {
  if (opacity <= 0) return
  if (opacity > 0.35) f.shadow(x,feet,size*0.52)
  f.art(key,x,feet-size*0.45,size,{flip,opacity,frame,swingMs})
}

export function caster(f:DemoFrame, role:string, x:number, opacity=1) {
  actor(f,hero(role),x,232,148,true,opacity,strike(f.t,.12,.84,'spell'))
}

export function burst(f:DemoFrame,key:string,x:number,y:number,size:number,t=f.t) {
  const p = ease(t,0.25,0.62)
  if (p > 0) f.art(key,x,y-12*p,size*(0.52+0.48*p),{opacity:p*(1-0.86*ease(t,0.64,0.98))})
}

export function changeForm(role:string,form:string,light:string,reverse=false) {
  return scene([hero(role),form,light],
    reverse ? ['變身的時限即將結束','灰燼從鎧甲向外飄散','恢復為原本的職業外觀']
      : ['準備進入新的形態','火環升起，身影交替','以新形態繼續行動'], f => {
      const fade = ease(f.t,0.39,0.6)
      const body = reverse ? fade : 1-fade
      caster(f,role,280,body)
      actor(f,form,280,232,174,true,1-body)
      burst(f,light,280,164,208)
    })
}

export function summon(role:string,companion:string,count:number,light:string,leave=false) {
  return scene([hero(role),companion,light],
    leave ? ['同伴仍在施術者身旁','同伴身影逐漸消散','同伴離開，只剩餘光']
      : ['施術者在前方召喚同伴','法陣在同伴腳下亮起',count===3 ? '三名僕從一同現身' : '同伴現身，加入隊伍'],f=>{
      caster(f,role,120)
      for(let i=0;i<count;i++) {
        const x=count===1 ? 385 : 265+i*101
        const y=i===1 ? 176 : 233
        const t=f.t-i*0.045
        const opacity=ease(t,0.34,0.73)
        burst(f,light,x,y-18,count===1 ? 156 : 114,t)
        actor(f,companion,x,y-14,count===1 ? 140 : 105,true,leave ? 1-opacity : opacity)
      }
    })
}
