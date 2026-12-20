// Test the actual game assets, including the encoder's attack and tail handling.
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { test } = require('node:test')

const attacks = ['cast-arcane', 'cast-fire', 'cast-ice', 'cast-storm', 'cast-venom', 'cast-hex']
const others = ['cast-heal', 'cast-ward', 'cast-warning', 'hound-inhale', 'hound-fire']
for (const name of [...attacks, ...others]) test(name, () => {
  const file = 'public/audio/spells/' + name + '.ogg'
  const [stream] = JSON.parse(execFileSync('ffprobe', ['-v','error','-show_streams','-of','json',file])).streams
  assert.equal(stream.codec_name, 'vorbis')
  assert.equal(stream.channels, 2)
  assert.equal(stream.sample_rate, '48000')
  const raw = execFileSync('ffmpeg', ['-v','error','-xerror','-i',file,'-f','f32le','-'])
  const pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4)
  const ms = Math.floor(pcm.length / 96)
  function rms(start, end, side = false) {
    let sum = 0
    for (let i = start * 96; i < end * 96; i += 2) {
      sum += ((pcm[i] + (side ? -1 : 1) * pcm[i+1]) / 2) ** 2
    }
    return Math.sqrt(sum / ((end - start) * 48))
  }
  const peak = pcm.reduce((p, x) => Math.max(p, Math.abs(x)), 0)
  const level = rms(0, ms)
  const width = rms(0, ms, true) / level
  const db = x => (20 * Math.log10(x)).toFixed(1)
  console.log(name, ms, 'ms, mono RMS', db(level), 'peak', db(peak), 'dBFS')
  assert.ok(ms >= 390 && ms < 1000)
  assert.ok(level > .032 && level < .065 && peak < .49, 'headroom for simultaneous casts')
  assert.ok(width > .055 && width < .5, 'centered stereo')
  assert.ok(pcm.slice(-480).every(x => Math.abs(x) < .004), 'tail fades away')
  if (name === 'cast-warning' || name === 'hound-inhale') {
    assert.ok(ms < 560 && rms(190, 310) > rms(0, 80), 'brief warning swells before the attack')
  }
  if (!attacks.includes(name)) return
  const release = rms(130, 165)
  assert.ok(rms(0, 100) > .009 && release > level * 1.5, 'wind-up then release')
  assert.ok(rms(310, 370) < release * .45, 'leave contact to the hit cue')
})
