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
  if (cry) {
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
  if (id === 'metal') assert.ok(rms(samples.slice(48*200)) > .13*rms(samples), info)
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
assert.equal(hashes.size,96)
assert.ok(bytes < 930000)
let maximum = 0
for (const a of surfaces) for (const b of weapons) {
  for (let i=0; i<Math.max(a.length,b.length); i++) {
    maximum = Math.max(maximum,Math.abs(.50*(a[i] ?? 0)+.32*(b[i] ?? 0)))
  }
}
assert.ok(maximum < .5)
console.log({bytes, unique: hashes.size, pairs: surfaces.length*weapons.length, maxMixDb: db(maximum)})
