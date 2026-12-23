// All times in milliseconds, frequencies in Hz. No source recordings.
const { mkdirSync, writeFileSync } = require('node:fs')
const { execFileSync } = require('node:child_process')
const dir = 'public/audio/strikes'
const ffmpeg = (args,input) => execFileSync('ffmpeg',['-v','error',...args],{input})
const hasVorbis = ffmpeg(['-encoders']).includes('libvorbis')
function encode(data, serial) {
  const pcm = Buffer.from(data.buffer)
  const raw = ['-f','f32le','-ac','1','-ar','48000','-i','-']
  const mux = ['-bitexact','-serial_offset',String(serial),'-f','ogg','-']
  if (hasVorbis) return ffmpeg([...raw,'-c:a','libvorbis','-q:a','6',...mux],pcm)
  // Homebrew's native FFmpeg encoder only accepts stereo. Guard VLC's final block.
  const wav = ffmpeg([...raw,'-af','apad=pad_dur=0.14','-f','wav','-'],pcm)
  const ogg = execFileSync('/Applications/VLC.app/Contents/MacOS/VLC',[
    '--ignore-config','--no-media-library','-I','dummy','--quiet','--play-and-exit',
    '--sout','#transcode{acodec=vorb,ab=128,channels=1,samplerate=48000}:std{access=file,mux=ogg,dst=-}','fd://0'
  ],{input:wav,timeout:20000})
  return ffmpeg(['-i','-','-t',String(data.length/48000),'-c:a','copy',...mux],ogg)
}

function render(name,take,ms,db) {
  let seed = [...name].reduce((x,c) => Math.imul(x,31)+c.charCodeAt(0),take)
  const random = () => ((seed = (Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  const pitch = [1,.936,1.063][take-1]
  const out = new Float32Array(ms*48)
  // Damped modes for solid contact; filtered noise for friction and debris.
  function voice(time, hz, decay, gain, q, sweep=0, attack=.32) {
    const start = Math.round(time*48*(.92+.16*random()))
    const step = Math.PI*2*hz*pitch*(.976+.048*random())/48000
    let phase=0, a=0, b=0
    const r = Math.exp(-step/(2*q))
    const drive = Math.sqrt(1-r*r)*1.55
    for(let i=start;i<out.length;i++) {
      const t=(i-start)/48
      if(t>decay*8) break
      const w = step*(1+sweep*Math.exp(-t/(decay*.45)))
      phase+=w
      let value=Math.sin(phase)
      if(q) {
        const x = a*r + drive*(random()*2-1)
        const y = b*r
        a=x*Math.cos(w)-y*Math.sin(w)
        b=x*Math.sin(w)+y*Math.cos(w)
        value=b
      }
      out[i]+=value*gain*Math.exp(-t/decay)*Math.min(1,t/attack)
    }
  }
  const body = (freq,level=1) => {
    voice(0,freq,25,level,0,1.65)
    voice(.6,freq*2.43,16,level*.72,1.8,.73)
    voice(0,freq*8,5,level*.75,1.1,.3)
  }
  const modes = (time,freqs,decay,gain) => freqs.forEach((f,i) =>
    voice(time+random()*.4,f,decay/(1+i*.2),gain/Math.sqrt(i+1),0,.008))
  const grit = (n,time,span,freq,decay,gain,q=2,sweep=0) => {
    for(let i=0;i<n;i++) {
      const p=random()**1.6
      voice(time+span*p,freq*(.63+random()*.86),decay*(.6+random()),gain*(1-.7*p),q,sweep)
    }
  }
  // Voiced pain calls: glottal pulses drive two moving vocal-tract resonances.
  // Leave the initial transient to the impact, even when playing at high speed.
  function call(start, length, from, to, throat, mouth, roughness, level=1) {
    let phase=0
    const filters = [throat,mouth].map(f => ({ f, x:0, y:0 }))
    for(let i=0;i<length*48 && start*48+i<out.length;i++) {
      const u=i/(length*48), t=i/48000
      const f=(to+(from-to)*(1-u)**2)*pitch*(1+.06*Math.sin(39*t)+roughness*.1*(random()-.5))
      phase=(phase+f/48000)%1
      const pulse=(Math.exp(-phase*11)-1/11)*(1+roughness*.54*Math.sin(t*175))
      const input=pulse+roughness*.14*(random()-.5)
      let v=0
      for(const filter of filters) {
        const w=Math.PI*2*filter.f*(1-.24*u+.13*Math.sin(u*Math.PI))/48000
        const r=Math.exp(-w*.12)
        const x=filter.x*r+input
        const y=filter.y*r
        filter.x=x*Math.cos(w)-y*Math.sin(w)
        filter.y=x*Math.sin(w)+y*Math.cos(w)
        v+=filter.y
      }
      out[start*48+i]+=v*level*.35*Math.min(1,t*85)*(1-u**2)
    }
  }
  switch(name) {
    case 'chitter':
      for(const [t,f] of [[65,960],[117,1260],[199,810],[245,590]]) {
        voice(t,f,19,.76,0,.85,3)
        voice(t,3900,14,.65,3,-.38)
      }
      break
    case 'moan':
      call(77,380,248,92,560,1490,.63)
      voice(92,880,100,.28,5,.8,40); break
    case 'bellow':
      call(65,235,144,62,490,885,1)
      call(293,133,85,53,332,680,.8,.55); break
    case 'screech':
      call(68,344,590,135,1120,2390,.72)
      voice(98,2110,95,.36,4,.8,18); break
    case 'hiss':
      for(const t of [80,135,189]) {
        voice(t,3490,75,.54,2,-.56,24)
        call(t,211,320,91,825,1800,1,.64)
      }
      break
    case 'rasp':
      call(72,289,183,83,725,1410,1)
      for(const t of [96,154,217]) modes(t,[622,1743,2791],28,.31)
      break
    case 'rattle':
      for(let i=0;i<9;i++) {
        const t=70+16*i+2*i*i
        modes(t,[820-i*42,1810-i*95,3540],7,.84-i*.06)
        voice(t,2110,11,.85-i*.07,3,.72)
      }
      break
    case 'thud':
    case 'padded':
    case 'plate':
      // Skin and cloth stay close. Let the fasteners move just after contact.
      voice(0,132,21,1.22,1.15,.8,1.2)
      voice(1,320,15,.74,1.08,.72)
      voice(0,865,6,.61,1.05,.3)
      grit(14,3,46,1180,5,.13,1.2)
      if(name==='padded') {
        // Muted wood against thick leather, then a short stuttering pull.
        modes(2,[238,451,819],12,1.08)
        voice(8,270,19,.88,1.85,.68)
        for(let i=0;i<9;i++) {
          const t=31+4*i+.55*i*i
          const g=.76-.068*i
          voice(t,430-24*i,6,g,3.8,.57)
          voice(t,980-45*i,5,g*.57,2.8,.48)
        }
      } else if(name==='plate') {
        // Dry edge, then separately damped scales settling against padding.
        modes(1,[958,1947,3190,4950],8,1.02)
        voice(1,3550,6,1.05,1.35,.43)
        for(const [t,g] of [[34,.72],[47,.54],[69,.42],[86,.22]]) {
          const r=.84+.36*random()
          modes(t,[1530*r,2590*r,4430*r,5630*r],5.4,g)
          voice(t,3150*r,4,g,2.6,.15)
        }
      }
      break
    case 'flesh':
      body(76,1.25); voice(1,315,22,.86,1.2,1)
      voice(27,150,13,.85,1.5,1.3)
      grit(23,2,65,850,3,.28,3,-.48); break
    case 'fur':
      body(104); grit(20,0,56,2100,7,.14)
      for(let i=0;i<11;i++) {
        const time=9+i*8+i*i*.24
        voice(time,315,6,.75-i*.05,3,.36)
        voice(time,676,5,.42-i*.03,5)
      }
      break
    case 'hide':
      body(146,.8); voice(0,1950,8,1,1.2,1.7)
      voice(12,460,23,.6,2,2); grit(14,7,42,2900,3,.28); break
    case 'bone':
      body(198,.6)
      for(const time of [0,17+random()*9,48+random()*15]) {
        const g=1-time/85
        modes(time,[640,1435,2450,3870],8,.75*g)
        voice(time,2850,4,.9*g,1.2)
      }
      grit(9,30,65,3850,2,.22); break
    case 'shell':
      voice(0,1960,12,.77,1.3,1.45)
      modes(0,[970,2130,2670,3980,5710],18,.74)
      grit(17,6,72,4010,4,.36,8); break
    case 'metal':
      // A hard edge bites, then skips. Only the upper steel modes keep ringing.
      voice(0,780,6,.54,1.9,.5)
      voice(0,5480,5,.93,1.8)
      modes(0,[1740,3210,4840,6930,8520],17,.61)
      modes(12,[2040,3720,5630],8,.32)
      grit(7,2,25,4700,5,.21,5)
      for(const f of [1870,2560,2960,3820,4670]) voice(0,f,114,.21,0,.004)
      break
    case 'stone':
      body(71,1.15); voice(0,380,19,.76,1.8)
      grit(17,3,84,804,9,.44,4); grit(19,0,112,3540,4,.29)
      for(const [t,g] of [[52,.81],[93,.56],[139,.36],[174,.24]]) {
        modes(t,[328,845,1320],8,g)
        voice(t,1850,6,g,2)
      }
      break
    case 'wood':
      modes(0,[293,568,1210,2337],25,.93)
      voice(0,780,9,.83,1,1.7); modes(19,[485,1430],11,.46)
      grit(12,4,65,1840,4,.21); break
    case 'glass':
      voice(0,3550,9,.87,1.3)
      modes(0,[1358,2612,3731,5203],34,.45)
      for(let i=0;i<22;i++) {
        const time=6+random()**1.4*155
        const f=1700+random()*3400
        modes(time,[f,f*1.64],15+random()*15,.34*(1-time/200))
      }
      break
    case 'spirit':
      voice(0,570,49,.76,1.7,2)
      voice(0,211,47,.88,3,.92)
      voice(9,1270,71,.58,6,-.68,34)
      voice(22,2190,60,.22,4,-.74,40); break
    case 'slime':
      body(117,.75); voice(0,870,21,.56,1.25,.93)
      grit(32,2,106,1010,6,.42,12,-.66)
      grit(26,7,125,3200,4,.24,3,-.42); break
    case 'cloth':
      voice(0,311,18,.82,1.1,1)
      voice(4,1450,32,.61,1.2,.65,9)
      grit(31,1,77,3150,5,.19,1.2); break
    case 'flame':
      body(76,.84); voice(0,310,39,.88,1,1.3)
      voice(1,1740,45,.46,1,1.1,6)
      grit(44,2,143,4230,1.7,.46); break
    case 'wing':
      for(const time of [0,19,47,86]) {
        const g=1-time/110
        voice(time,694,13,g,1.4,1.25,2)
        grit(13,time,24,4270,5,.23*g,1)
      }
      break
    case 'blade':
      voice(0,2010,23,.93,1,1.64)
      modes(0,[1870,3058,4598],29,.51)
      grit(24,0,51,4800,3,.25); break
    case 'blunt':
      body(68,1.24); modes(2,[154,309,493],23,.6)
      voice(0,1340,7,.73,1); break
    case 'claw':
      for(const time of [0,15,34]) {
        voice(time,1430,9,.86,2,1.7)
        grit(11,time,15,3270,3,.31)
      }
      break
    case 'bite':
      body(162,.71); voice(0,1130,7,.92,1.3,1)
      modes(21,[750,1725,2793],9,.77)
      grit(17,17,46,1320,4,.46,4,-.37); break
    case 'arrow':
      voice(0,2120,5,1,1,1.7); voice(0,635,11,.81,2)
      modes(2,[342,928,2490],23,.58); grit(8,1,30,4200,3,.19); break
    case 'spell':
      voice(0,220,28,.89,2,2.8); voice(0,1250,26,.72,1.3,2)
      grit(27,3,87,2480,8,.26,8,-.65); break
    case 'fist':
      body(111); voice(0,1120,7,.72,1,1)
      voice(3,310,17,.73,1.2); break
    case 'bowstring':
      // The string slaps the stave, hums briefly, and the shaft leaves on a thin rush of air.
      voice(0,1480,5,.92,1.1,1.2); voice(0,182,30,1.05,0,.55)
      modes(0,[236,471,718,1190],26,.72)
      voice(7,2650,34,.52,1.5,-.45,9)
      grit(6,1,16,3600,3,.16); break
    case 'knell-swing': {
      // Air gathers along the edge before the broad, rough slicing pass.
      const pass = [72,76,68][take-1]
      voice(0,760,93,.89,1.8,-.55,28)
      voice(0,2760,74,.74,1.6,-.57,35)
      voice(5,5500,72,.52,2.4,-.63,34)
      voice(9,195,102,1.05,1.3,1.75,54)
      voice(28,475,77,.94,1.65,1.21,41)
      voice(28,1130,84,.91,2,1.57,42)
      voice(39,2110,62,.96,2.4,1.27,30)
      voice(43,3260,49,.79,3.8,1.04,23)
      grit(23,43,46,3040,10,.18,9,.27)
      for(let i=0;i<out.length;i++) {
        const t=i/48
        out[i]*=t<pass ? .42+.58*(t/pass)**1.6 : Math.exp(-(t-pass)/23)
      }
      // A cold scrape settles into a soft, low shiver after the cut.
      voice(66,195,79,.25,2,.44,27)
      voice(69,461,81,.16,4,.21,28)
      for (const [hz,level] of [[167,.1],[317,.11],[530,.1],[948,.083],[1473,.077],[2354,.068],[3482,.054]]) {
        voice(65,hz,86,level,0,.019,37)
        voice(61,hz*1.027,70,level*1.75,19,.09,32)
      }
      break
    }
    case 'knell':
      voice(0,1790,19,.93,1,1.37)
      modes(0,[194,399,513,916,1440,2130,3690],78,.58)
      modes(3,[204,503,1720,3840],57,.34)
      grit(11,0,39,4420,4,.24); break
  }
  let last=0, high=0
  for(let i=0;i<out.length;i++) {
    const x=out[i]
    high=.995*high+x-last
    last=x
    out[i]=Math.tanh(.68*high)*Math.min(1,i/48,(out.length-i)/850)
  }
  const factor=10**(db/20)/Math.max(...out.map(Math.abs))
  return out.map(x => x*factor)
}
mkdirSync(dir,{recursive:true})
const attacks = { blade:147, blunt:156, claw:124, bite:123, arrow:117, spell:181, fist:116, knell:218 }
// Keep the original Ogg serial numbers stable by appending new surfaces after attacks.
const cries = { chitter:345, moan:487, bellow:460, screech:445, hiss:480, rasp:399, rattle:390 }
const durations = {
  flesh:180, fur:190, hide:154, bone:156, shell:155, metal:275, stone:220,
  wood:164, glass:254, spirit:270, slime:190, cloth:162, flame:225, wing:178,
  ...attacks,
  thud:127, padded:165, plate:163, ...cries, 'knell-swing':298, bowstring:176,
}
for(const [index,[name,ms]] of Object.entries(durations).entries()) {
  for(let take=1;take<=3;take++) {
    const id=name+'-'+take
    if(process.argv.length>2 && !process.argv.slice(2).includes(id)) continue
    const data=render(name,take,ms,name in attacks ? -8.35 : name in cries ? -7.25 : name === 'knell-swing' || name === 'bowstring' ? -6.2 : -5.35)
    writeFileSync(dir+'/'+id+'.ogg',encode(data,index*3+take))
  }
}
