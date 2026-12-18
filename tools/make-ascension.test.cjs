// Inspect the actual game asset without rewriting it.
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const file = 'public/audio/level-up.ogg'
const [stream] = JSON.parse(execFileSync('ffprobe', ['-v','error','-show_streams','-of','json', file])).streams
assert.equal(stream.codec_name, 'vorbis')
assert.equal(stream.channels, 2)
assert.equal(stream.sample_rate, '48000')
const raw = execFileSync('ffmpeg', ['-v','error','-xerror','-i',file,'-f','f32le','-'])
const pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4)
assert.ok(pcm.length >= 1400 * 96 && pcm.length <= 2000 * 96)
const peak = pcm.reduce((p, x) => Math.max(p, Math.abs(x)), 0)
assert.ok(peak > .35 && peak < .7, 'leave room for the killing blow')
function rms(start, end, side = false) {
  let power = 0
  for (let i = start * 96; i < end * 96; i += 2) {
    power += ((pcm[i] + (side ? -1 : 1) * pcm[i+1]) / 2) ** 2
  }
  return Math.sqrt(power / ((end - start) * 48))
}
const bloom = rms(300, 600)
assert.ok(rms(0, 60) > .035 && bloom > .055, 'strike and resolution survive mono playback')
const width = rms(300, 600, true) / bloom
assert.ok(width > .05 && width < .7, 'centered with stereo reflections')
assert.ok(rms(1200, 1400) < bloom * .28, 'recedes after the flash')
assert.ok(pcm.slice(-960).every(x => Math.abs(x) < .003), 'no cut at end')
console.log({ seconds: pcm.length / 96000, peak, bloom, width })
