// Inspect the actual game asset without rewriting it.
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const file = 'public/audio/boss-entrance.ogg'
const [stream] = JSON.parse(execFileSync('ffprobe', ['-v','error','-show_streams','-of','json', file])).streams
assert.equal(stream.codec_name, 'vorbis')
assert.equal(stream.channels, 2)
assert.equal(stream.sample_rate, '48000')
const raw = execFileSync('ffmpeg', ['-v','error','-xerror','-i',file,'-f','f32le','-'])
const pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4)
assert.ok(pcm.length >= 2000 * 96 && pcm.length <= 2250 * 96)
const peak = pcm.reduce((p, x) => Math.max(p, Math.abs(x)), 0)
assert.ok(peak > .35 && peak < .7, 'leave room for combat')
function rms(start, end, side = false) {
  let power = 0
  for (let i = start * 96; i < end * 96; i += 2) {
    power += ((pcm[i] + (side ? -1 : 1) * pcm[i+1]) / 2) ** 2
  }
  return Math.sqrt(power / ((end - start) * 48))
}
const horn = rms(520, 800)
assert.ok(rms(0, 90) > rms(250, 340) * 1.4, 'first drum leaves a gap')
assert.ok(rms(360, 450) > rms(250, 340) * 1.4, 'second drum lands')
assert.ok(horn > .045, 'horn audible in mono')
const width = rms(520, 800, true) / horn
assert.ok(width > .05 && width < .75, 'centered with stereo reflections')
assert.ok(rms(1400, 1600) < horn * .3, 'reverb recedes')
assert.ok(pcm.slice(-960).every(x => Math.abs(x) < .003), 'no cut at end')
console.log({ seconds: pcm.length / 96000, peak, horn, width })
