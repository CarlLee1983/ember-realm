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

let seed = 927
const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
const dry = new Float32Array(1880 * 48)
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
air(0, .055, .63, 1.6, 2, 12)
air(0, .018, .09, 3.9, 9, 85)
mode(3, 74, .74, 5, 142, 1.5)
mode(2, 147, .56, 3, 124, .51)
mode(0, 234, .41, 2, 64, .39)
mode(0, 312, .36, 2, 27, .21)
mode(1, 376, .33, 1, 32, .19)
mode(16, 87, .42, 9, 120, .48)
// The upper modes of the struck metal decay faster than its tuned core.
for (const [hz, gain, decay] of [[440,.35,256],[587,.31,203],[881,.25,242],[1370,.18,125],[1756,.117,171],[2066,.133,114],[3237,.105,73],[4717,.072,41]]) {
  mode(5, hz, gain, 1, decay)
  mode(8, hz * 1.006, gain * .67, 2, decay * .82)
}

// The flame moves from a low rush of air into a narrow, brighter hiss.
air(0, .009, .04, 3.1, 190, 98)
air(27, .031, .103, 1.57, 231, 130)
air(120, .09, .27, .91, 210, 143)
air(212, .27, .73, .33, 177, 178)
for (let n = 0; n < 49; n++) {
  const time = 151 + 560 * random()
  const hz = (600 + 1.48 * time) * (1 + random() * 1.93)
  const gain = (.032 + .06 * random()) * Math.sin((time - 145) / 580 * Math.PI)
  mode(time, hz, gain, .6, 6 + random() * 20, -.047)
  mode(time, hz * 1.48, gain * .62, .8, 10, -.061)
}
// Slightly detuned players. Shape the partials around three vocal
// registers, with a slower attack and faster release on high harmonics.
function section(ms, pitch, level, rise, fall) {
  for (let player = 0; player < 6; player++) {
    const root = pitch * (1 + (player - 2.5) * .0024)
    const onset = ms + random() * 31
    const vowel = 550 + random() * 125
    for (let h = 1; h <= 16 && root * h < 4800; h++) {
      const hz = root * h
      const formant = (center, width) => Math.exp(-(((hz - center) / width) ** 2))
      const tone = .58 + 1.36 * formant(vowel, 200) + .91 * formant(1210, 250) + .5 * formant(2650, 460)
      mode(onset, hz, level * tone / (h ** 1.41), rise + h, fall / (1 + .075 * h), -.055, .105)
    }
  }
}
section(0, 146.83, .19, 235, 258)
section(13, 220, .127, 263, 224)
section(52, 293.66, .112, 279, 250)
section(86, 370, .094, 310, 270)
section(118, 440, .078, 314, 267)
section(157, 587.33, .067, 324, 271)
mode(170, 880, .089, 230, 238, -.14)
mode(219, 1174, .075, 263, 236, -.13)
mode(277, 1763, .043, 244, 210, -.13)
const stereo = new Float32Array(dry.length * 2)
for (let channel = 0; channel < 2; channel++) {
  const wet = new Float32Array(dry.length)
  for (let tap = 0; tap < 220; tap++) {
    const ms = 17 + (tap + random()) * 4
    const delay = Math.round(ms * 48)
    const gain = (random() < .5 ? -1 : 1) * .123 * Math.exp(-ms / 244)
    for (let i = delay; i < dry.length; i++) wet[i] += dry[i - delay] * gain
  }
  let hall = 0
  for (let i = 0; i < dry.length; i++) {
    hall += .33 * (wet[i] - hall)
    const fade = Math.min(1, i / 96, (dry.length - 1 - i) / 8640)
    stereo[2*i+channel] = fade * .55 * Math.tanh(.85 * (dry[i] + hall))
  }
}
writeFileSync("public/audio/level-up.ogg", encode(stereo, 104))
