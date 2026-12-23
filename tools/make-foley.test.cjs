const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')

const materials = 'flesh fur hide bone shell metal stone wood glass spirit slime cloth flame wing'.split(' ')
const actions = 'blade blunt claw bite arrow spell fist knell'.split(' ')
const cries = 'chitter moan bellow screech hiss rasp rattle'.split(' ')
const hashes = new Set()
let bytes = 0
const db = x => 20 * Math.log10(x)
const peak = samples => Math.max(...samples.map(Math.abs))
// 20 ms gives 50 Hz bins. Measure energy shares relative to the entire window.
function metalSpectrum(samples, ms) {
  const window = samples.slice(ms*48, (ms+20)*48)
  const power = rms(window)**2
  let low=0, edge=0, strongest=0
  for(let hz=0; hz<=24000; hz+=50) {
    // Goertzel recurrence for one frequency bin.
    const c = 2*Math.cos(2*Math.PI*hz/48000)
    let a=0, b=0
    for(const x of window) {
      const next=x+c*a-b
      b=a
      a=next
    }
    const share=(hz && hz<24000 ? 2 : 1)*(a*a+b*b-c*a*b)/(window.length**2*power)
    if(hz<1200) low+=share
    if(hz>=2400 && hz<8000) edge+=share
    strongest=Math.max(strongest,share)
  }
  return {low, edge, strongest}
}
function read(id, take, target) {
  const path = 'public/audio/strikes/' + id + '-' + take + '.ogg'
  const input = readFileSync(path)
  bytes += input.length
  const header = input.indexOf(Buffer.from('\x01vorbis'))
  assert.ok(header > 0 && input[header+11] === 1 && input.readUInt32LE(header+12) === 48000, path)
  const raw = execFileSync('ffmpeg', ['-v','error','-xerror','-i','-','-f','f32le','-'], {input})
  const samples = new Float32Array(raw.buffer, raw.byteOffset, raw.length/4)
  hashes.add(createHash('sha256').update(raw).digest('hex'))
  const level = db(peak(samples))
  const ms = samples.length/48
  const info = [path, ms, level, samples[0], peak(samples.slice(-48))].join(' ')
  const cry = cries.includes(id)
  assert.ok(cry ? ms >= 300 && ms <= 560 : ms >= 70 && ms <= 330, info)
  assert.ok(Math.abs(target-level) < 2, info)
  if (id === 'knell-swing') {
    // Broad wind pressure gives way to a bright scrape and then a darker steel resonance.
    const intake = metalSpectrum(samples,10)
    const blade = metalSpectrum(samples,50)
    const wake = metalSpectrum(samples,160)
    const detail = info+' '+JSON.stringify({intake,blade,wake})
    assert.ok(blade.edge > .23 && blade.edge > intake.edge*1.5 && blade.strongest < .2, detail)
    assert.ok(blade.low > .3 && blade.low < .67 && wake.low > .72 && wake.edge < .14, detail)
    assert.ok(ms >= 295 && ms <= 320, info)
    const body = rms(samples.slice(48*55,48*90))
    const relative = (from,to=ms) => rms(samples.slice(48*from,48*to))/body
    assert.ok(body > .14 && body < .24 && relative(0,25) > .20 && relative(0,25) < .38, info)
    assert.ok(relative(95,125) < .5, info)
    assert.ok(relative(125) < .2 && relative(180) > .06 && relative(180) < .13, info)
    assert.ok(relative(260) < .055, info)
  } else if (cry) {
    assert.ok(peak(samples.slice(0,48*40)) < .01, info)
    assert.ok(peak(samples.slice(48*180)) > .05, info)
  } else assert.ok(peak(samples.slice(0,144)) > .04 && Math.abs(samples[0]) < .03, info)
  assert.ok(peak(samples.slice(-48)) < .015, info)
  // The soft thump dies out first. Stone fragments settle before the metal ring.
  if (id === 'flesh') assert.ok(rms(samples.slice(48*100)) < .08*rms(samples), info)
  if (id === 'stone') {
    assert.ok(rms(samples.slice(48*100)) > .2*rms(samples), info)
    assert.ok(rms(samples.slice(48*200)) < .08*rms(samples), info)
  }
  if (id === 'metal') {
    const attack = metalSpectrum(samples,0)
    const ring = metalSpectrum(samples,90)
    const detail = path+' '+JSON.stringify({attack,ring})
    assert.ok(attack.low < .2 && attack.edge > .4 && attack.strongest < .4, detail)
    assert.ok(ring.low < .03 && ring.strongest < .45, detail)
    assert.ok(rms(samples.slice(48*200)) > .13*rms(samples), info)
  }
  return samples
}
function bank(ids, target) {
  const all = ids.flatMap(id => {
    const takes = [1,2,3].map(t => read(id,t,target))
    // Equal waveform at different gains would still have a unique hash.
    const dot = (a,b) => a.reduce((sum,x,i) => sum+x*(b[i] ?? 0),0)
    for (const [a,b] of [[0,1],[0,2],[1,2]]) {
      const x = takes[a]
      const y = takes[b]
      const similarity = dot(x,y)/Math.sqrt(dot(x,x)*dot(y,y))
      assert.ok(Math.abs(similarity)<.9, id+' variants too close: '+similarity)
    }
    return takes
  })
  const range = values => [Math.min(...values), Math.max(...values)].map(x => x.toFixed(2))
  console.log({
    files: all.length,
    ms: range(all.map(x => x.length/48)),
    peakDb: range(all.map(x => db(peak(x)))),
    rmsDb: range(all.map(x => db(Math.sqrt(x.reduce((n,v) => n+v*v,0)/x.length)))),
  })
  return all
}
const rms = a => Math.sqrt(a.reduce((sum,x) => sum+x*x,0)/a.length)
function playerBank(id, duration, tailStart) {
  const takes = bank([id],-5)
  for (const samples of takes) {
    // Allow one extra Vorbis block, but require silence past 140 ms.
    assert.ok(samples.length <= 48*duration + 1024)
    const padding = samples.slice(48*140)
    if (padding.length) assert.ok(peak(padding) < .001)
    const tail = db(rms(samples.slice(48*tailStart))/rms(samples.slice(0,48*30)))
    assert.ok(tail < -24, id+' sustained impact: '+tail)
  }
  return takes
}
// Leather friction and the last loose scale settle just before 105 ms.
const gear = [...playerBank('thud',127,80), ...playerBank('padded',165,105), ...playerBank('plate',163,105)]
const surfaces = [...bank(materials,-5), ...gear]
const weapons = bank(actions,-8)
bank(cries,-7)
const swings = bank(['knell-swing'],-6)
const strings = bank(['bowstring'],-6)
assert.equal(hashes.size,102)
// The twang must clear before the arrow lands, 60 ms after release at the closest range.
for (const samples of strings) assert.ok(rms(samples.slice(48*100)) < .12*rms(samples.slice(0,48*40)))
assert.ok(bytes < 930000)
let maximum = 0
for (const a of surfaces) for (const b of weapons) {
  for (let i=0; i<Math.max(a.length,b.length); i++) {
    maximum = Math.max(maximum,Math.abs(.50*(a[i] ?? 0)+.32*(b[i] ?? 0)))
  }
}
assert.ok(maximum < .5)
console.log({bytes, unique: hashes.size, pairs: surfaces.length*weapons.length, maxMixDb: db(maximum)})

// Bound any alignment from 105 ms onward, including every swing and contact take.
for (const swing of swings) {
  assert.ok(maximum + .55*peak(swing.slice(48*105)) < .55)
}
