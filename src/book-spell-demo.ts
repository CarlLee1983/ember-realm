import { knellFrame } from './render/knell-motion'
import { attackMs, contactMs, releaseMs } from './render/frame-clock'
import { sheet, stride, strike } from './book-demo-frames'
import type { BookDemo, DemoFactory } from './book-demo'
import { classes } from './data/classes'
import { skills } from './data/skills'
import { actor, ally, boar, burst, caster, changeForm, ease, fx, hero, image, knight, scene, summon, wolf } from './book-spell-art'

const status = (id:string) => image('statuses/'+id)
const item = (id:string) => image('items/'+id)
const warden = hero('warden')
const boss = sheet('monsters/forge-colossus')

const outcome:Record<string,string>={
  'draw-flame':'嘲諷成功時敵人轉向自己', 'cinder-arrow':'纏身的灰燼能使敵人減速',
  lull:'若敵人沉睡，受擊就會醒來', frostbind:'冰凍成功時敵人無法行動', hush:'沉默可阻止敵人施法',
  opening:'留下烙痕並降低敵人防禦', 'hearth-quake':'震擊有機會使敵人暈眩',
  finale:'引爆目標身上的烙痕', ambush:'突襲後解除隱身狀態',
  'battle-fervor':'近戰攻擊的傷害提高', 'ash-ward':'護體的灰燼提高防禦',
  'riposte-stance':'近戰受擊前有機會反擊', 'ember-sight':'用弓射擊更容易命中',
  'ash-stride':'移動和出手速度提高', 'ward-of-ash':'自己的魔法抗性提高',
  'ember-surge':'力量、敏捷與機動性提高', 'blade-frenzy':'出手更快，也更容易閃避',
  'lamp-ward':'友方防禦與傷害減免提高', 'lamp-valor':'友方近戰傷害與命中提高',
  'all-lamps':'友方獲得強化並持續回血',
  'swift-wind':'攻擊和移動都更快',
  'giant-strength':'力量提高 3 點',
  'cats-grace':'敏捷提高 3 點',
  'stone-skin':'岩石護身，防禦提高',
  'blade-blessing':'近戰與遠程傷害提高',
  'clear-mind':'每次回復更多魔力',
  'life-bloom':'戰鬥中也能持續回血',
  'arcane-fire':'法術傷害提高',
}

export const skillDemo:DemoFactory = ({id}) => {
  const role=Object.keys(classes).find(k=>classes[k].skills.some(s=>s.skillId===id))!
  const skill=skills[id]
  const e=skill.effect
  const cast=image('casts/'+id)
  const assets=[hero(role),cast]
  const circle=skill.shape?.kind==='self-circle'
  if (e.kind==='passive') {
    const book=item('book-'+id)
    const icon=image('skills/'+id)
    return scene([hero(role),book,cast,icon],['研讀這本被動技能書','書頁的光芒融入角色','習得後無須主動施放'],f=>{
      const p=ease(f.t,0.15,0.54)
      actor(f,hero(role),220,236,152,true)
      f.art(book,378-119*p,156-34*Math.sin(p*Math.PI),90-46*p,{opacity:1-p})
      burst(f,cast,250,155,184)
      const learned=ease(f.t,0.53,0.81)
      f.art(icon,265+89*learned,146-27*learned,65,{opacity:learned})
    },'town')
  }
  if(e.kind==='enter-form') return changeForm(role,'motion/forms/'+e.formId,cast)
  if(e.kind==='summon') return summon(role,'motion/companions/'+e.companionKind,e.count,cast)
  if(e.kind==='rally'||e.kind==='recall') {
    const rally=e.kind==='rally'
    const badge=image('buffs/rally-command')
    return scene([...assets,ally,...(rally?[wolf,badge]:[])],rally ?
      ['施術者先鎖定敵人','號令同伴集中進攻','同伴轉向目標並獲得強化'] :
      ['同伴遠離了施術者','召回的燈火同時亮起','同伴回到施術者身旁'],f=>{
        const p=ease(f.t,0.35,0.8)
        caster(f,role,135)
        const x=rally ? 228+104*p : p<0.5 ? 425 : 260
        if (rally) actor(f,wolf,451,221,124)
        actor(f,ally,x,248,116,true,rally ? 1 : Math.abs(2*p-1),rally?stride(ally,p):8)
        for (const at of [135,x]) burst(f,cast,at,189,132)
        if (rally) f.art(badge,x,108,40,{opacity:p})
      })
  }
  if(e.kind==='heal'||e.kind==='buff'||e.kind==='shield'||e.kind==='mp-restore'||e.kind==='stealth') {
    // 魔抗屏障能指定同伴，但怪物法術只計玩家的魔抗。示範選擇對自己施放。
    const companion=skill.beneficiary==='ally'&&id!=='ward-of-ash'
    const single=companion&&!circle
    const badge=e.kind==='buff' ? image('buffs/'+id) : e.kind==='heal' ? fx('heal') :
      e.kind==='mp-restore' ? fx('mana') : status(e.kind)
    const end={buff:'受益者獲得技能加成',heal:'治療之光回復生命',shield:'護盾可吸收後續傷害',
      stealth:'身影淡去，進入隱身', 'mp-restore':'生命轉化為可用魔力'}[e.kind]
    return scene([...assets,badge,...(companion?[ally]:[])],
      [circle ? '同伴站在施術者周圍' : single ? '選擇一位同伴施法' : e.kind==='mp-restore' ? '準備消耗部分生命' : '角色準備對自己施放',
        circle ? '光芒籠罩自己與同伴' : single ? '技能效果落在同伴身上' : '技能光芒在身上展開',outcome[id]??end],f=>{
        const p=ease(f.t,0.49,0.79)
        caster(f,role,single ? 142 : 280,e.kind==='stealth' ? 1-0.68*p : 1)
        if (companion) actor(f,ally,410,235,119,!single)
        if (circle) actor(f,ally,150,235,119,true)
        for(const x of circle ? [150,280,410] : single ? [410] : [280]) {
          burst(f,cast,x,184,circle ? 140 : 180)
          f.art(badge,x,113-44*p,48,{opacity:p})
        }
      })
  }
  if(e.kind==='dash') return scene([...assets,wolf],['鎖定前方的敵人','朝敵人方向快速突進','停在敵人身旁，沒有攻擊'],f=>{
    const p=ease(f.t,0.22,0.72)
    actor(f,wolf,430,226,136)
    burst(f,cast,100+160*p,173,165)
    actor(f,hero(role),105+193*p,232,148,true,1,stride(hero(role),p))
  })
  return attack(role,cast,id)
}

function attack(role:string,light:string,id?:string) {
  const skill=id ? skills[id] : undefined
  const e=skill?.effect
  const shape=skill?.shape?.kind
  const around=shape==='self-circle'
  const group=shape==='target-circle'
  const line=shape==='line'
  const shot=role==='ashhunter'||id==='firebolt'||light===fx('bolt')
  const close=!around&&!shot&&(e?.kind==='strike'||!skill)
  const count=e?.kind==='strike' ? e.hits??e.shots??1 : 1
  const start=count>1 ? (shot ? .1 : .34) : (shot ? .08 : .28)
  const beat=count>1 ? .125 : (shot ? .56 : .73)-start
  const launch=start+beat*((shot ? releaseMs : contactMs)/attackMs)
  const projectile=shot&&!group
  const arrow=projectile&&role==='ashhunter'
  const contact=projectile ? (count>1 ? launch+.25 : .69) : launch
  const badges=e?.kind==='status' ? [status(e.status)] : e?.kind==='strike'&&e.marks ? e.marks.map(m=>status(m.status)) :
    e?.kind==='strike'&&e.onHit ? [status(e.onHit.status)] : []
  const knell=light===fx('slash-knell')
  const sourceArt=knell?knight:hero(role)
  const captions:BookDemo['captions']=[
    around ? '敵人靠近施術者兩側' : id==='finale' ? '選擇帶有烙痕的敵人' : id==='ambush' ? '隱身接近鎖定的敵人' :
      id==='blood-strike' ? '消耗部分生命蓄力' : close ? '靠近敵人，準備出手' : '瞄準前方的攻擊目標',
    around ? '以自己為中心向外施放' : group ? '技能在目標周圍展開' : line ? '箭矢沿直線貫穿敵人' :
      count>1 ? shot ? '朝同一目標連射三箭' : '朝同一目標連斬三下' : shot ? '從遠處射向鎖定目標' : close ? '向前踏步，揮刃斬擊' : '法術落在目標身上',
    (id && outcome[id]) || (badges.length ? '命中的敵人留下烙痕' : around||line||group ? '範圍內的敵人受到波及' : '命中時目標閃出火花')]
  const demo=scene([sourceArt,...(arrow?[]:[light]),wolf,fx('hit'),...badges,
    ...(around||group||line?[boar]:[]),...(id==='finale'?[status('brand')]:[])],captions,f=>{
    const t=f.t
    const p=ease(t,0.27,0.69)
    const impact=ease(t,0.54,0.77)
    const advance=ease(t,.1,.28)
    const source=around ? 280 : close ? 164+108*advance : 110
    const x=group ? 360 : line ? 315 : 423
    const from=161, to=line ? 474 : x
    const targets=[x,...(around ? [130] : line||group ? [466] : [])]
    const kind=shot?'arrow':close?'melee':'spell'
    const elapsed=t-start
    const active=elapsed>=0 && elapsed<count*beat
    const local=active ? elapsed%beat : 0
    const swingMs=knell && active ? (t-contact)*attackMs/beat : undefined
    let frame=swingMs!==undefined ? knellFrame(swingMs) : active ? strike(local,0,beat,kind) : 8
    if(close && t<.28)frame=stride(sourceArt,advance)
    actor(f,sourceArt,source,knell?236:232,knell?193:148,true,id==='ambush' ? 0.3+0.7*impact : 1,frame,swingMs)
    targets.forEach((at,i)=>{
      const dx=at<source?-1:1
      const y=group&&i ? 196 : 231
      actor(f,i?boar:wolf,at,y,i?115:135,dx<0)
      if (id==='finale') f.art(status('brand'),at,77,40,{opacity:1-impact})
      if(count>1) {
        for(let n=0;n<count;n++) {
          const age=t-(contact+n*beat)
          if(age>=0 && age<.075)f.art(fx('hit'),at-30+n*9,y-84+n*16,80,{opacity:1-ease(age,0,.075)})
        }
      } else if(e?.kind!=='status') {
        if(close || projectile) {
          // 貫穿箭等速飛行，每個目標在箭抵達時亮起。burst 在 .62 達到最亮。
          const hitAt=line ? launch+(contact-launch)*(at-from)/(to-from) : contact
          if(t>=hitAt) burst(f,fx('hit'),at-30,y-57,light===fx('hit')?132:85,.62+t-hitAt)
        } else burst(f,fx('hit'),at-dx*30,y-57,85,t-.25)
      }
      badges.forEach((badge,j)=>f.art(badge,at+(j-(badges.length-1)/2)*44,y-144,42,{opacity:impact}))
    })
    // 三道攻勢共用一張特效，出手和命中火花逐拍播放。
    if(projectile) {
      for(let n=0;n<count;n++){
        const time=t-n*beat
        if(time<launch || time>=contact)continue
        const travel=line ? (time-launch)/(contact-launch) : ease(time,launch,contact)
        const ax=from+(to-from)*travel, ay=154+16*travel
        if(arrow)f.arrow(ax,ay,148/3,Math.atan2(16,to-from),id==='cinder-arrow')
        else f.art(light,ax,ay,108,{angle:0.75})
      }
    } else if(count>1) {
      const swing=ease(local,0,beat)
      if(active)f.art(light,316+60*swing,175-25*swing,160,{opacity:Math.sin(Math.PI*swing),angle:0.9*swing-0.45})
    } else if(light===fx('hit')) {
      return
    } else if(knell||light===fx('slash-steel')) {
      f.art(light,324+42*p,135+43*p,154,{angle:p-0.52,opacity:Math.sin(Math.PI*p)})
    } else if(around) {
      burst(f,light,280,170,248)
    } else if(group) {
      burst(f,light,408,120+49*p,202)
    } else {
      burst(f,light,close?335+34*p:x,170,154)
    }
  })
  if(!projectile || count===1)return demo
  // 連射的火花短暫，手動示範取瞄準、末箭離弦和末箭命中的畫面。
  const last=(count-1)*beat
  const inset=beat*.05
  return {...demo,moments:[launch-inset,launch+last+inset,contact+last+inset] as const}
}

function melee(start:number,end:number) {
  return {frame:(t:number)=>strike(t,start,end),contact:start+(end-start)*contactMs/attackMs}
}

export const effectDemo:DemoFactory = ({id}) => {
  const light=fx(id)
  switch (id) {
    case 'arrow': return attack('ashhunter',light)
    case 'bolt': return attack('flamespeaker',light)
    case 'hit':
    case 'slash-steel':
    case 'slash-knell': return attack('warden',light)
    case 'transform':
    case 'revert': return changeForm('warden',knight,light,id==='revert')
    case 'summon':
    case 'dismiss': return summon('lampbearer','motion/companions/lamp-wisp',1,light,id==='dismiss')
    case 'counter':
    case 'absorb': {
      const counter=id==='counter'
      const leapAttack=melee(.12,.86), reply=melee(.35,.8)
      const hitAt=counter ? reply.contact : leapAttack.contact
      const badge=counter ? image('buffs/riposte-stance') : status('shield')
      return scene([warden,wolf,badge,light],counter ?
        ['擺好反擊姿態迎敵','避開近戰攻擊，出手反擊','反擊的光芒落在敵人身上'] :
        ['角色已經有護盾保護','敵人撲向護盾，光芒亮起','護盾吸收來襲的傷害'],f=>{
          const leap=ease(f.t,0.12,0.41)-ease(f.t,0.5,0.86)
          const x=407-107*leap
          actor(f,wolf,x,230,146,false,1,leapAttack.frame(f.t))
          actor(f,warden,185,232,158,true,1,counter?reply.frame(f.t):8)
          f.art(badge,182,65,42)
          if(f.t>=hitAt)burst(f,light,counter?x:214,174,148,.62+f.t-hitAt)
        })
    }
    case 'monster-cast':
    case 'monster-burst': {
      const warn=id==='monster-cast'
      return scene([boss,warden,ally,fx('monster-cast'),fx('monster-burst')],warn ?
        ['熔鐵巨像準備震地','施法預警在巨像身上亮起','趁震地前撤出範圍'] :
        ['巨像腳下亮起預警','熔鐵向四周炸開','爆裂波及附近的角色'],f=>{
          const retreat=ease(f.t,warn?0.34:0.5,0.85)
          const back=retreat*(warn?68:20)
          actor(f,boss,280,220,182,false,1,strike(f.t,warn ? .33 : 0,warn?1:.76,'spell'))
          actor(f,warden,146-back,253,130,true,1,stride(warden,retreat))
          actor(f,ally,411+back,243,116,false,1,stride(ally,retreat))
          burst(f,fx('monster-cast'),280,160,177,f.t+(warn?0:0.37))
          burst(f,fx('monster-burst'),280,184,256,f.t-(warn?0.5:0))
        })
    }
    case 'boss-fall':
    case 'level-up': {
      const level=id==='level-up'
      const foe=level?wolf:boss
      const finalBlow=melee(.04,.72)
      return scene([warden,foe,light,fx('hit')],level ?
        ['冒險者擊敗了敵人','經驗足夠時金光升起','升級光芒環繞冒險者'] :
        ['向首領發動最後一擊','首領在光芒中消散','首領消失，餘燼散落'],f=>{
          const p=ease(f.t,finalBlow.contact,level?0.5:0.76)
          actor(f,warden,220,232,148,true,1,finalBlow.frame(f.t))
          actor(f,foe,370,230,level?138:184,false,1-p)
          if(f.t>=finalBlow.contact)f.art(fx('hit'),337,167,93,{opacity:1-p})
          burst(f,light,level?200:370,157-10*p,202,level?f.t-0.1:f.t-finalBlow.contact+.25)
        })
    }
    case 'recall':
    case 'teleport': {
      const recall=id==='recall'
      const source=recall?item('return-scroll'):image('props/portal')
      const gate=image('props/gate')
      return scene([warden,source,gate,light],recall ?
        ['在野外使用回城卷軸','回城光芒包圍冒險者','冒險者抵達城門前'] :
        ['冒險者準備離開據點','傳送光柱在兩地亮起','冒險者抵達另一處據點'],f=>{
          const p=ease(f.t,0.16,0.5)
          const q=ease(f.t,0.51,0.84)
          f.art(gate,413,157,180)
          if (recall) f.art(source,235-78*p,147-45*Math.sin(Math.PI*p),70,{opacity:1-p})
          else f.art(source,132,151,165)
          actor(f,warden,138,243,144,true,1-p)
          actor(f,warden,377,252,144,true,q)
          burst(f,light,142,163,192)
          burst(f,light,386,169,193,f.t-0.16)
        },recall?'meadow':'town')
    }
    case 'revive': {
      const shrine=image('props/shrine')
      return scene([warden,shrine,light],['角色倒下，準備重生','白羽升起，身影重現','角色在據點重新站起'],f=>{
        const p=ease(f.t,0.22,0.77)
        f.art(shrine,375,152,188)
        actor(f,warden,211,238,152,true,p)
        burst(f,light,217,207-65*p,210)
      },'town')
    }
    case 'heal':
    case 'mana': {
      const hp=id==='heal'
      const potion=item(hp?'hp-potion':'mp-potion')
      return scene([warden,potion,light],[hp?'準備飲用生命藥水':'準備飲用魔力藥水','飲下藥水，光芒升起',
        hp?'藥水為角色回復生命':'藥水為角色回復魔力'],f=>{
          const p=ease(f.t,0.13,0.48)
          actor(f,warden,244,237,168,true)
          f.art(potion,385-103*p,174-58*p,88-38*p,{angle:-1.6*p,opacity:1-ease(f.t,0.37,0.56)})
          burst(f,light,246,222-78*ease(f.t,0.33,0.93),180)
        })
    }
    case 'enhance':
    case 'shatter': {
      const broken=id==='shatter'
      const anvil=image('props/anvil')
      const scroll=item('weapon-enhance-scroll')
      const blade=item('cinder-blade')
      return scene([warden,anvil,scroll,blade,light],['準備用卷軸強化武器','卷軸的力量注入武器',broken?
        '武器毀損，碎片四散':'強化成功，武器泛起光輝'],f=>{
          const p=ease(f.t,0.12,0.45)
          const q=ease(f.t,0.45,0.8)
          actor(f,warden,134,242,146,true)
          f.art(anvil,368,209,149)
          f.art(scroll,229+119*p,142-36*Math.sin(p*Math.PI),81,{opacity:1-p})
          f.art(blade,366,136-35*q,129,{angle:-0.39*q,opacity:broken?1-q:1})
          burst(f,light,366,151-23*q,200)
        },'town')
    }
    default: throw new Error('未設定圖鑑演示 '+id)
  }
}
