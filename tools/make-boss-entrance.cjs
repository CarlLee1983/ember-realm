// Run from the game root. Original synthesis, milliseconds and Hz, 48 kHz stereo.
const { execFileSync } = require('node:child_process')
const { writeFileSync } = require('node:fs')
const ffmpeg = (args, input) => execFileSync('ffmpeg', ['-v', 'error', ...args], { input })
const vorbis = ffmpeg(['-encoders']).includes('libvorbis')

function encode(samples, serial) {
  const raw = ['-f', 'f32le', '-ac', '2', '-ar', '48000', '-i', '-']
  const mux = ['-bitexact', '-serial_offset', String(serial), '-f', 'ogg', '-']
  const pcm = Buffer.from(samples.buffer)
  if (vorbis) return ffmpeg([...raw, '-c:a', 'libvorbis', '-q:a', '6', ...mux], pcm)
  // Same libvorbis fallback as make-foley. Pad before transcoding to protect the tail.
  const wav = ffmpeg([...raw, '-af', 'apad=pad_dur=0.14', '-f', 'wav', '-'], pcm)
  const ogg = execFileSync('/Applications/VLC.app/Contents/MacOS/VLC', [
    '--ignore-config', '--no-media-library', '-I', 'dummy', '--quiet', '--play-and-exit',
    '--sout', '#transcode{acodec=vorb,ab=192,channels=2,samplerate=48000}:std{access=file,mux=ogg,dst=-}', 'fd://0',
  ], { input: wav, timeout: 20000 })
  return ffmpeg(['-i', '-', '-t', String(samples.length / 96000), '-c:a', 'copy', ...mux], ogg)
}

let seed = 461
const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
const dry = new Float32Array(2140 * 48)
const tau = 2 * Math.PI
// Rise on a half-cosine, then let each mode ring independently.
// A negative bend scoops into pitch. Positive bends model drum skin tension.
function mode(ms, hz, gain, attack, decay, bend = 0, drift = 0) {
  const start = Math.round(ms * 48)
  const phase = random() * tau
  const wobble = 4 + random() * 2
  for (let i = start; i < Math.min(dry.length, start + 48 * (attack + 8 * decay)); i++) {
    const t = (i - start) / 48
    const env = t < attack ? .5 - .5 * Math.cos(Math.PI * t / attack) : Math.exp((attack - t) / decay)
    const cycles = hz * (t - bend * 27 * Math.exp(-t / 27) + drift * Math.sin(phase + tau * wobble * t / 1000))
    dry[i] += gain * env * Math.sin(phase + tau * cycles / 1000)
  }
}

// Bellows and sparks: two low-pass filters carve a band out of noise.
function air(ms, low, high, gain, attack, decay) {
  let fast = 0, slow = 0
  for (let i = ms * 48; i < dry.length; i++) {
    const t = (i - ms * 48) / 48
    fast += high * (random() - .5 - fast)
    slow += low * (fast - slow)
    dry[i] += (fast - slow) * gain * Math.min(1, t / attack) * Math.exp(Math.min(0, attack - t) / decay)
  }
}
// Two skin sizes, the second a fifth below the first. Short, woody mallet contact.
for (const [ms, pitch, gain] of [[0, 82.41, .82], [360, 55, 1]]) {
  air(ms, .06, .42, gain * 1.7, 2, 14)
  air(ms, .02, .116, gain * 3.2, 6, 68)
  mode(ms, pitch, gain * 1.2, 5, 161, 1.26)
  mode(ms + 1, pitch * 1.59, gain * .69, 3, 112, .39)
  mode(ms, pitch * 2.13, gain * .56, 4, 94, .25)
  mode(ms + 2, pitch * 3.6, gain * .41, 3, 48, .12)
  mode(ms, 613, gain * .27, 1, 19, .08)
}

// Brass choir: staggered breaths, sliding up into A and E. Let the buzz
// peak after the low partials and die away first.
air(283, .022, .095, .87, 112, 162)
for (const [ms, pitch, gain] of [[278, 109.8, .53], [311, 110.32, .46], [358, 164.81, .41]]) {
  for (let h = 1; h <= 15; h++) {
    const hz = h * pitch
    const bell = .63 + 1.24 * Math.exp(-(((hz - 520) / 295) ** 2))
    mode(ms, hz, gain * bell / h, 141 + 7 * h, 291 / (1 + .12 * h), -.09, .083)
  }
}

const stereo = new Float32Array(dry.length * 2)
for (let channel = 0; channel < 2; channel++) {
  const wet = new Float32Array(dry.length)
  for (let tap = 0; tap < 220; tap++) {
    const ms = 17 + (tap + random()) * 4
    const delay = Math.round(ms * 48)
    const gain = (random() < .5 ? -1 : 1) * .088 * Math.exp(-ms / 292)
    for (let i = delay; i < dry.length; i++) wet[i] += dry[i - delay] * gain
  }
  let hall = 0
  for (let i = 0; i < dry.length; i++) {
    hall += .106 * (wet[i] - hall)
    const fade = Math.min(1, i / 96, (dry.length - 1 - i) / 8640)
    stereo[2*i+channel] = fade * .55 * Math.tanh(.85 * (dry[i] + hall))
  }
}
writeFileSync("public/audio/boss-entrance.ogg", encode(stereo, 109))
