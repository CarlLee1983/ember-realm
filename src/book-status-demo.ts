import { skills } from './data/skills'
import { sheet, stride, strike } from './book-demo-frames'
import { classes } from './data/classes'
import type { StatusKind } from './data/status'
import type { BookDemo, DemoFactory, DemoFrame } from './book-demo'

const tau=Math.PI*2
const step=(t:number,a:number,b:number)=>Math.max(0,Math.min(1,(t-a)/(b-a)))
const pulse=(t:number,a:number,b:number)=>Math.sin(Math.PI*step(t,a,b))
const badge=(id:string)=>'illustrations/statuses/'+id
const effect=(id:string)=>'illustrations/effects/'+id
const hero=(id:string)=>'motion/classes/'+id
const wolf=sheet('monsters/ash-wolf')
const knight=sheet('forms/knell-knight')
const ally=sheet('companions/merc-hearth-blade')
type Captions=BookDemo['captions']
const phases:Record<StatusKind,Captions>={
  stun:['受到衝擊','暈眩，無法行動','等待暈眩解除'],
  bind:['鎖鏈收緊','受到束縛','無法移動與出手'],
  freeze:['寒霜聚集','凍結，無法行動','冰晶封住腳步'],
  slow:['原來的步伐','腳步逐漸放慢','移動與出手減速'],
  silence:['準備施法','法術遭封鎖','仍可使用技藝'],
  sleep:['睡意襲來','睡眠，無法行動','等待醒來'],
  dot:['受到持續傷害','傷害再次生效','每秒承受傷害'],
  taunt:['守爐衛引火','敵人改變目標','朝嘲諷者進攻'],
  brand:['瞄準目標','烙痕附著','目標承受更多傷害'],
  'defense-down':['鎖定目標','護甲受到削弱','防禦降低'],
  stealth:['煙幕升起','身影淡去','靠得太近仍會被察覺'],
  form:['使用變身卷軸','喪鐘騎士現身','換用新的戰鬥姿態'],
  combo:['使出連擊技','累積連擊層數','連擊傷害與攻速提高'],
  shield:['展開護盾','攻擊被護盾吸收','耗盡時護盾消失'],
}

function ring(f:DemoFrame,x:number,y:number,r:number,color:string,opacity=1,ratio=.3){
  if(opacity<=0||r<=0)return
  const c=f.ctx
  c.save()
  c.globalAlpha=opacity
  c.beginPath()
  c.ellipse(x,y,r,r*ratio,0,0,tau)
  c.fillStyle=color+'24'
  c.fill()
  c.strokeStyle=color
  c.lineWidth=2
  c.shadowColor=color
  c.shadowBlur=12
  c.stroke()
  c.restore()
}

function motes(f:DemoFrame,x:number,y:number,r:number,color:string,n=12){
  const c=f.ctx
  c.save()
  c.fillStyle=color
  c.shadowColor=color
  c.shadowBlur=8
  for(let i=0;i<n;i++){
    const u=(i*.618+f.t*2.3)%1
    const px=x+r*Math.sin(i*2.4+u*.8),py=y-u*98+15*Math.cos(i)
    const d=2+i%3
    c.globalAlpha=Math.sin(Math.PI*u)
    c.beginPath()
    c.moveTo(px,py-1.6*d)
    c.lineTo(px+d,py)
    c.lineTo(px,py+1.6*d)
    c.lineTo(px-d,py)
    c.fill()
  }
  c.restore()
}

function ice(f:DemoFrame,x:number,y:number){
  const c=f.ctx
  for(let i=0;i<9;i++){
    const a=i/8*Math.PI
    const bx=x+69*Math.cos(a),by=y+17*Math.sin(a)
    const h=(48+(i*23)%80)*step(f.t,.08+i*.025,.47+i*.04)
    if(!h)continue
    const tip=bx+Math.cos(a)*20
    c.save()
    c.beginPath()
    c.moveTo(bx-13,by)
    c.lineTo(tip,by-h)
    c.lineTo(bx+14,by)
    const grad=c.createLinearGradient(bx,by-h,bx,by)
    grad.addColorStop(0,'#efffff')
    grad.addColorStop(1,'#398cc492')
    c.fillStyle=grad
    c.fill()
    c.strokeStyle='#c6fcff'
    c.stroke()
    c.beginPath()
    c.moveTo(bx,by)
    c.lineTo(tip,by-h)
    c.lineTo(bx+12,by)
    c.fillStyle='#508fcca1'
    c.fill()
    c.restore()
  }
}

const extra:Partial<Record<StatusKind,string[]>>={
  form:[knight,effect('transform')],shield:[effect('absorb')],
  taunt:[wolf],combo:[effect('slash-steel')],
  stealth:['illustrations/casts/smoke-veil'],dot:[effect('hit')],stun:[effect('hit')],
  brand:[effect('hit')],'defense-down':[effect('shatter')],
}

function condition(id:StatusKind):BookDemo {
  const who=id==='stealth'?'smokewalker':id==='combo'?'bladedancer':id==='silence'?'flamespeaker':'warden'
  const targetMob=id==='brand'||id==='defense-down'
  const actor=targetMob?wolf:['combo','taunt','slow'].includes(id)?sheet('classes/'+who):hero(who)
  return {
    assets:[actor,badge(id),...(extra[id]??[])],
    durationMs:id==='dot'?3000:2800,moments:[.10,.5,.88],captions:phases[id],
    draw(f){
      const {ctx:c,t,art,shadow}=f
      const impact=pulse(t,.34,.62)
      const fade=step(t,.21,.6)
      const x=id==='slow'?406-160*(1-Math.pow(1-t,3)):id==='taunt'?369:280
      const y=254
      const swing=id==='combo'?Math.max(pulse(t,.04,.28),pulse(t,.36,.56),pulse(t,.64,.81)):0
      const form=id==='form'&&t>=.4
      const size=targetMob||form?218:210
      const pose=form?knight:actor
      const alpha=id==='stealth'?1-.76*fade:1
      const accent=id==='freeze'||id==='shield'||id==='slow'?'#8cddff':targetMob||id==='dot'?'#ff8b58':'#ffda79'
      const beat=Math.sin(t*tau*2)
      shadow(x,y,140)
      ring(f,x,y,62+12*fade+beat*2,accent,.35+.5*fade)
      if(id==='slow'){
        for(let i=1;i<=3;i++){
          const u=step(t-i*.058,0,1)
          const distance=1-Math.pow(1-u,3)
          art(actor,406-160*distance,154,210,{opacity:.22-i*.05,frame:stride(actor,distance)})
        }
      }
      if(id==='taunt'){
        const advance=step(t,.26,.76)
        const px=111+161*advance
        shadow(px,y,120)
        art(wolf,px,168,183,{flip:true,frame:t<.76?stride(wolf,advance):strike(t,.76,1)})
        ring(f,367,174,30+131*step(t,0,.42),'#ffdc80',pulse(t,0,.42),.8)
      }
      const frame=id==='slow'?stride(actor,(406-x)/160)
        :id==='taunt'?strike(t,0,.38)
        :id==='combo'?t<.32?strike(t,.04,.28):t<.6?strike(t,.36,.56):strike(t,.64,.81)
        :undefined
      art(pose,x,y-size*.48,size,{opacity:alpha,frame})
      switch(id){
        case 'freeze':
          ice(f,x,y)
          motes(f,x,y-46,78,'#d9faff')
          break
        case 'bind':
          for(let i=0;i<24;i++){
            const a=i*tau/24
            c.save()
            c.translate(x+(96-41*fade)*Math.cos(a),y-39-43*fade+17*Math.sin(a))
            c.rotate(.3*Math.cos(a))
            c.strokeStyle=i%2?'#967658':'#fce3ab'
            c.lineWidth=3
            c.beginPath();c.ellipse(0,0,10,i%2?3:6,0,0,tau);c.stroke()
            c.restore()
          }
          break
        case 'shield':
          ring(f,x,157,87,'#74defb',step(t,0,.18)*(1-step(t,.7,.89)),1.19)
          f.arrow(71+115*step(t,.17,.43),151,size/3,0,false,1-step(t,.42,.48))
          art(effect('absorb'),198,153,125,{opacity:impact})
          break
        case 'form':
          art(effect('transform'),x,198,248,{opacity:pulse(t,.1,.73)})
          motes(f,x,y,92,'#ffdb7c')
          break
        case 'combo':
          art(effect('slash-steel'),x-65,158,138,{opacity:swing,angle:-.7+swing})
          for(let i=0;i<3;i++)ring(f,x-22+i*22,44,7,'#ffd174',t>[.09,.41,.69][i]?1:.15,1)
          break
        case 'dot': {
          const u=t*3%1
          art(effect('hit'),x,155,110,{opacity:pulse(u,0,.52)})
          motes(f,x,y-21,52,accent)
          break
        }
        case 'stealth':
          art('illustrations/casts/smoke-veil',x,180,204,{opacity:pulse(t,.02,.72)})
          motes(f,x,y,66,'#cab2ff')
          break
        case 'stun':
          art(effect('hit'),x,115,119,{opacity:pulse(t,0,.29)})
          for(let i=0;i<4;i++){
            const a=t*tau*1.66+i*tau/4
            ring(f,x+48*Math.cos(a),64+13*Math.sin(a),5,'#ffd45e',1,1)
          }
          break
        case 'sleep': case 'silence':
          art(badge(id),x+47,61+beat*4,53,{opacity:step(t,0,.28)})
          if(id==='sleep')motes(f,x+44,110,23,'#bfccff',5)
          else ring(f,x+47,61+beat*4,29,'#dc92ff',fade,1)
          break
        case 'brand': case 'defense-down':
          art(effect(id==='brand'?'hit':'shatter'),x,170,136,{opacity:impact})
          art(badge(id),x,162-92*fade,60,{opacity:step(t,.13,.37)})
          motes(f,x,y,71,accent,9)
          break
      }
    },
  }
}

function benefit(id:string,name:string):BookDemo {
  const who=Object.keys(classes).find(key=>classes[key].skills.some(s=>s.skillId===id))!
  const skill=skills[id]
  const group=skill.beneficiary==='ally' || skill.effect.kind==='rally'
  const result=skill.effect.kind==='buff' && skill.effect.group ? skill.description.split('。')[0] : name+'生效中'
  const rally=id==='rally-command'
  const veil=id==='smoke-veil'
  const caster=sheet('classes/'+who)
  const icon='illustrations/buffs/'+id
  const cast='illustrations/casts/'+id
  return {
    assets:[icon,cast,caster,...(group?[ally]:[]),...(rally?[wolf]:[])],
    captions:[veil?'解除隱身':rally?'同伴聽從號令':'施放'+name,group?'同伴獲得增益':'增益生效',veil?'解除後攻速提高':result],
    durationMs:2650,moments:[.12,.5,.9],
    draw(f){
      const {art,shadow,t}=f
      const first=step(t,0,.35)
      const aura=step(t,.16,.42)
      const x=group?357:280
      const center=rally?216:x
      const tint=group?'#ffe79c':veil?'#cbabff':'#ffbe69'
      shadow(x,258,124)
      if(!rally)ring(f,x,258,78*first,tint,.86)
      art(caster,x,157,210,{frame:strike(t,0,.42,'spell'),opacity:veil ? .32+.68*first : 1})
      if(group){
        const px=rally?217-49*step(t,.4,.85):196
        shadow(px,260,120)
        ring(f,px,260,62*aura,tint)
        art(ally,px,181,164,{frame:rally?stride(ally,step(t,.4,.85)):undefined})
        if(rally){
          shadow(89,227,90)
          art(wolf,89,166,130,{flip:true})
        }
      }
      art(cast,center,173,175+63*first,{opacity:pulse(t,0,.73)})
      motes(f,center,232,80,tint)
      const at=group&&!rally?[x,196]:[center]
      at.forEach(px=>art(icon,px,110-58*aura,47,{opacity:aura}))
    },
  }
}

export const statusDemo:DemoFactory=entry=>entry.folder==='buffs'?benefit(entry.id,entry.name):condition(entry.id as StatusKind)
