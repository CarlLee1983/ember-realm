import { buffStats } from './render/buff-text'
import { attackMs, contactMs, releaseMs } from './render/frame-clock'
import { sheet, stride, strike } from './book-demo-frames'
import type { BookDemo, DemoFactory, DemoFrame } from './book-demo'
import { classes } from './data/classes'
import { ammoSlotId, equipmentSlots } from './data/equipment'
import { forms } from './data/forms'
import { items, type ItemDef } from './data/items'
import { quests } from './data/quests'
import { skills } from './data/skills'
import { weaponTypes } from './data/weapons'

const item = (id:string) => 'illustrations/items/' + id
const fx = (id:string) => 'illustrations/effects/' + id
const ui = (id:string) => 'illustrations/ui/' + id
const hero = (id:string) => 'motion/classes/' + id
const effect = fx('hit')

function phase(t:number, start:number, end:number) {
  const p = Math.max(0, Math.min(1,(t-start)/(end-start)))
  return p*p*(3-2*p)
}

function scene(assets:string[], captions:BookDemo['captions'], draw:BookDemo['draw'], battle=false): BookDemo {
  return { assets:[...new Set([...assets,effect])], captions, moments:[.06,.5,.95],
    durationMs:3200, background:battle?'meadow':'town', draw }
}

// 與遊戲裝備欄分開畫的部位示意，避免把職業立繪誤當成逐件換裝。
function socket({ctx}:DemoFrame,x:number,y:number,r:number,lit:number) {
  ctx.save()
  ctx.fillStyle='#21160fee'
  ctx.strokeStyle='#c69050'
  ctx.lineWidth=3
  ctx.beginPath()
  ctx.ellipse(x,y,r,r,0,0,Math.PI*2)
  ctx.fill()
  ctx.stroke()
  ctx.lineWidth=1.5
  ctx.strokeStyle='#fdd693'
  ctx.beginPath()
  ctx.ellipse(x,y,r-5,r-5,0,0,Math.PI*2)
  ctx.stroke()
  if(lit>0){
    ctx.lineWidth=4
    ctx.strokeStyle='#ffdc7e'
    ctx.beginPath()
    ctx.ellipse(x,y,r+3,r+3,0,-Math.PI/2,2*Math.PI*lit-Math.PI/2)
    ctx.stroke()
  }
  ctx.restore()
}

function carry(f:DemoFrame, key:string, x:number, y:number, p:number, size=90) {
  const arc=Math.sin(Math.PI*p)
  f.art(key,115+(x-115)*p,170+(y-170)*p-Math.min(78,y*.48)*arc,136+(size-136)*p,{angle:.32*arc})
  if(p>.72)f.art(effect,x+size*.31,y-size*.29,60,{opacity:phase(p,.72,1)})
}

function collect(id:string, def?:ItemDef) {
  const coin=id==='gold'
  const quest=def?.quest && quests.find(q=>q.objective.kind==='collect' && q.objective.itemId===id)
  const destination=quest?sheet('npcs/'+quest.npc):ui(coin?'coin-purse':'inventory')
  const mark=ui(quest?'quest':coin?'coin-purse':'inventory')
  return scene([item(id),destination,mark],quest?['任務所需的物品','收齊後交給委託人','交付任務物品']:
    coin?['拾取金幣','收進錢袋','可用於交易']:['拾取素材','放入背包','可向商人出售'],f=>{
    const p=phase(f.t,.14,.82)
    const x=412-92*p
    f.shadow(x,256,154)
    f.art(destination,x,166,192,quest?{frame:stride(destination,p)}:{angle:Math.sin(Math.PI*p)*.07})
    if (quest) f.art(mark,x+70,74,74,{opacity:p})
    f.shadow(115,248,100*(1-p))
    if(coin){
      for(let i=0;i<3;i++){
        const q=phase(f.t,.06+.1*i,.6+.1*i)
        f.art(item(id),90+35*i+(x-90-35*i)*q,193-96*Math.sin(Math.PI*q),82-42*q,{angle:q*4,opacity:1-q})
      }
    }else{
      f.art(item(id),115+(x-115)*p,174-80*Math.sin(Math.PI*p),128-64*p,{angle:p*.6,opacity:1-phase(p,.8,1)})
    }
    if(p>.6)f.art(effect,x-42,128,80,{opacity:phase(p,.6,1)})
  })
}

function gear(id:string,d:ItemDef) {
  const slot=d.ammo?ammoSlotId:d.slot!
  const label=equipmentSlots.find(s=>s.id===slot)!.name
  const stamp='illustrations/slots/'+slot
  const wearer=hero(d.classRestriction?.[0] ?? (d.ammo?'ashhunter':'warden'))
  const y:Record<string,number>={head:77,necklace:104,body:126,cloak:128,offhand:155,hands:170,ring:184,feet:246,ammo:156}
  const dock=Math.min(241,Math.max(83,y[slot]))
  return scene([item(id),stamp,wearer],['查看'+label+'欄',d.ammo?'將箭束裝入彈藥欄':'對準'+label+'部位',d.ammo?'備妥弓箭用的彈藥':label+'欄配置示意'],f=>{
    const p=phase(f.t,.16,.82)
    const x=380
    const touch=x+(slot==='offhand'?50:slot==='head'?0:-24)
    f.shadow(x,270,132)
    f.art(wearer,x,157,240)
    const {ctx}=f
    ctx.save()
    ctx.strokeStyle='#ffe1a0'
    ctx.lineWidth=2
    ctx.beginPath()
    ctx.moveTo(244,dock)
    ctx.lineTo(touch,y[slot])
    ctx.stroke()
    ctx.restore()
    f.art(effect,touch,y[slot],22+10*p)
    socket(f,244,dock,58,p)
    f.art(stamp,244,dock,82,{opacity:(1-p)*.8})
    f.shadow(110,250,104*(1-p))
    carry(f,item(id),244,dock,p,83)
  })
}

function weapon(id:string,d:ItemDef) {
  const type=d.weaponType!
  const weapon=weaponTypes[type]
  const bow=weapon.damageClass==='ranged'
  const blunt=['blunt','staff','lamp-staff'].includes(type)
  const dual=type==='dual-daggers'
  const spin=type==='whirl-blade'
  const action=bow?'瞄準放箭':blunt?'舉起敲擊':dual?'雙刃交錯揮擊':spin?'旋身揮擊':'向前揮砍'
  const actor=d.classRestriction?.[0] ?? Object.keys(classes).find(k=>classes[k].weaponTypes.includes(type))!
  const pose=sheet('classes/'+actor,type)
  const start=bow ? .08 : .28, end=bow ? .81 : .72
  const strikeAt=start+(end-start)*(bow ? releaseMs : contactMs)/attackMs
  const impactAt=bow ? .68 : strikeAt
  const target='motion/monsters/ash-beetle'
  const path=fx('slash-steel')
  return scene([item(id),pose,target,...(bow?[]:[path])],[weapon.name+' · 武器欄',action,bow?'箭矢命中示意':'近戰命中示意'],f=>{
    const t=f.t
    const advance=phase(t,.08,.28)
    const stroke=phase(t,.32,.68)
    const recover=phase(t,.72,.94)
    const hit=Number(t>=impactAt)
    const x=bow?202:204+78*advance-35*recover
    const mx=408
    f.shadow(mx,246,133)
    f.art(target,mx,183,148)
    f.shadow(x,254,120)
    let frame=strike(t,start,end,bow?'arrow':'melee')
    if(!bow && t<start)frame=stride(pose,advance)
    if(!bow && t>end)frame=stride(pose,1-recover)
    f.art(pose,x,166,193,{flip:true,frame})
    if(bow){
      const q=phase(t,strikeAt,impactAt)
      if(t>=strikeAt) f.arrow(252+172*q,144+64*q-25*Math.sin(Math.PI*q),193/3,
        Math.atan2(64-25*Math.PI*Math.cos(Math.PI*q),172),false,1-recover)
    }else{
      const arc=Math.sin(Math.PI*stroke)
      if(blunt){
        f.art(effect,x+82,110+99*stroke,88,{opacity:arc})
      }else if(arc>.01){
        f.art(path,x+74,153,179,{angle:spin ? stroke*Math.PI*2 : stroke*2-1,opacity:arc})
        if(dual)f.art(path,x+66,170,158,{angle:1-stroke*2,opacity:arc,flip:true})
      }
    }
    if(hit) f.art(effect,mx-33,194,120-50*recover,{opacity:hit})
    const pin=phase(t,.09,.32)
    socket(f,84,153+68*pin,66-23*pin,hit)
    f.art(item(id),84,153+68*pin,102-39*pin)
  },true)
}

function consume(id:string, d:ItemDef) {
  const use=d.use!
  const key=item(id)
  switch(use.kind) {
    case 'buff': {
      const role=d.classRestriction?.[0] ?? 'warden'
      const actor=sheet('classes/'+role)
      const speed=use.bonuses?.moveSpeed ?? 0
      return scene([key,actor],[d.classRestriction?'限'+classes[role].name:'全職業可用','使用'+d.name,buffStats(use)+' · '+use.durationMs/1000+' 秒'],f=>{
        const lift=phase(f.t,.14,.46)
        const lit=phase(f.t,.42,.65)
        const progress=Math.max(0,f.t-.52)*(1+speed/100)
        const x=246+(speed?216*progress:0)
        f.shadow(x,263,120)
        f.art(actor,x,169,198,{flip:true,frame:stride(actor,speed?progress:0)})
        f.art(key,91+126*lift,176-63*lift,117-61*lift,{angle:1.8*lift,opacity:1-lit})
        if(lit){
          f.art(effect,x,161,200,{opacity:Math.sin(Math.PI*lit)})
          socket(f,x,53,38,lit)
          f.art(key,x,53,58,{opacity:lit})
        }
      })
    }
    case 'restore':
    case 'eat': {
      const food=use.kind==='eat'
      const health=!food && !!use.hp
      const amount=food?use.satiety:use.hp??use.mp!
      const meter=food?'飽食度':health?'HP':'MP'
      const color=food?'#efb54b':health?'#f04d42':'#4896ed'
      const glow=fx(food?'level-up':health?'heal':'mana')
      const actor=hero(health||food?'warden':'flamespeaker')
      return scene([key,actor,glow],['查看'+meter,food?'食用'+d.name:'飲用'+d.name,meter+' 最多回復 '+amount],f=>{
        const p=phase(f.t,.13,.55)
        const fill=phase(f.t,.48,.88)
        const x=316
        f.shadow(x,241,120)
        f.art(actor,x,148,193)
        f.art(key,115+(x-144)*p,153-62*p,122-62*p,{angle:food ? .28*p : 1.95*p,opacity:1-fill})
        if(fill)f.art(glow,x,170-36*fill,183,{opacity:fill})
        const {ctx}=f
        ctx.save()
        ctx.fillStyle='#26150f'
        ctx.fillRect(142,256,276,24)
        ctx.strokeStyle='#e2b875'
        ctx.lineWidth=2
        ctx.strokeRect(142,256,276,24)
        ctx.fillStyle=color
        ctx.fillRect(146,260,72+165*fill,16)
        ctx.fillStyle='#fff8de77'
        ctx.fillRect(146,260,72+165*fill,4)
        ctx.restore()
        if(fill) f.art(effect,218+165*fill,268,48,{opacity:fill})
      })
    }
    case 'learn-skill': {
      const icon='illustrations/skills/'+use.skillId
      const skill=skills[use.skillId]
      return scene([key,icon,ui('skills')],['查看技能書','符合職業與等級後研讀','學習「'+skill.name+'」'],f=>{
        const p=phase(f.t,.08,.55)
        const rise=phase(f.t,.35,.87)
        const x=130+150*p
        f.shadow(x,254,190)
        f.art(key,x,166+44*p,166,{angle:-.22*p,opacity:1-p})
        f.art(ui('skills'),x,178+41*p,226,{opacity:p})
        if(rise){
          f.art(effect,x,192-92*rise,120+66*rise,{opacity:rise})
          f.art(icon,x,187-101*rise,38+68*rise,{angle:.7*(1-rise),opacity:rise})
        }
      })
    }
    case 'transform': {
      const formId=use.tier===forms['knell-knight'].tier?'knell-knight':Object.keys(forms).find(id=>forms[id].tier===use.tier)!
      const form=forms[formId]
      const model=formId==='knell-knight'?sheet('forms/'+formId):'motion/forms/'+formId
      return scene([key,hero('warden'),model,fx('transform')],['展開'+d.name,'達到等級後選擇形態','變身示例 · '+form.name],f=>{
        const p=phase(f.t,.08,.53)
        const change=phase(f.t,.43,.73)
        const x=280
        f.shadow(x,267,156)
        f.art(hero('warden'),x,157,222,{opacity:1-change})
        f.art(key,110+120*p,166-75*p,124-60*p,{angle:p*.53,opacity:1-phase(f.t,.35,.59)})
        if(change) f.art(model,x,155,244,{opacity:change})
        const flare=Math.sin(Math.PI*phase(f.t,.2,.86))
        if(flare>0) f.art(fx('transform'),x,151,285,{angle:f.t*2,opacity:flare})
      })
    }
    case 'enhance': {
      const armor=use.enhanceClass==='armor'
      const target=item(armor?'iron-helm':'iron-sword')
      return scene([key,target,'illustrations/props/anvil',fx('enhance')],['選擇'+(armor?'防具':'武器'),'使用'+d.name,use.blaze?'成功示例 · 提升 1 至 3 階':'成功示例 · 提升 1 階'],f=>{
        const p=phase(f.t,.1,.57)
        const strike=phase(f.t,.46,.7)
        const result=phase(f.t,.63,.88)
        const x=366-86*p
        f.shadow(x,266,178)
        f.art('illustrations/props/anvil',x,219,147)
        f.art(target,x,124+31*strike-58*result,140,{angle:-.48+.55*strike})
        f.art(key,114+162*p,144-60*Math.sin(Math.PI*p),119-31*p,{angle:.34*p,opacity:1-strike})
        f.art(fx('enhance'),x,145,235,{opacity:Math.sin(Math.PI*phase(f.t,.34,.84))})
        if(result)f.art(effect,x+29,56,82,{opacity:result})
      })
    }
    case 'return-to-settlement':
      return scene([key,'illustrations/props/portal',hero('warden'),fx('recall')],['展開回城卷軸','啟動回城法陣','返回綁定據點'],f=>{
        const p=phase(f.t,.1,.52)
        const travel=phase(f.t,.41,.81)
        const x=travel<.5?205:421
        f.art('illustrations/props/portal',420,155,216,{opacity:.36+.64*p})
        f.shadow(x,254,124)
        f.art(hero('warden'),x,164,194,{opacity:1-Math.sin(travel*Math.PI)})
        f.art(key,88+90*p,151-62*p,112-32*p,{opacity:1-p})
        f.art(fx('recall'),x,165,232,{opacity:Math.sin(Math.PI*phase(f.t,.15,.88))})
      })
    case 'open-teleport':
      return scene([key,ui('location'),'illustrations/props/portal'],['使用引路燼符','開啟據點清單','選擇傳送目的地'],f=>{
        const p=phase(f.t,.12,.77)
        f.art('illustrations/props/portal',368-178*p,163,206)
        f.art(key,110+73*p,177-90*p,126-63*p,{opacity:1-p})
        for(let i=0;i<3;i++){
          const row=phase(f.t,.24+i*.13,.57+i*.13)
          if(row)f.art(ui('location'),485-95*row,83+76*i,72,{opacity:row})
        }
        if(p>.8)f.art(effect,443,159,58,{opacity:phase(p,.8,1)})
      })
    case 'reset-attributes':
    case 'grant-points': {
      const reset=use.kind==='reset-attributes'
      const marker=ui(reset?'reset':'character')
      return scene([key,marker],[d.name,reset?'開啟配點畫面':'檢查使用次數上限',reset?'重新分配屬性點':'增加可分配點數'],f=>{
        const p=phase(f.t,.12,.67)
        const settle=phase(f.t,.56,.91)
        f.art(key,112+128*p,155-63*Math.sin(Math.PI*p),132-65*p,{opacity:1-p})
        f.art(marker,374-94*p,134,132,{angle:reset?p*Math.PI*2:0})
        for(let i=0;i<5;i++){
          const x=280+(i-2)*56
          const y=reset?238-(i%3)*22*(1-p):238
          socket(f,x,y,18,settle)
          const light=reset?1-p:i===2?settle:0
          if(light)f.art(effect,x,y,47,{opacity:light})
        }
      })
    }
  }
}

export const itemDemo: DemoFactory = ({id}) => {
  if(id==='gold')return collect(id)
  const d=items[id]
  switch(d.kind){
    case 'misc': return collect(id,d)
    case 'armor':
    case 'ammo': return gear(id,d)
    case 'weapon': return weapon(id,d)
    case 'consumable': return consume(id,d)
  }
}
