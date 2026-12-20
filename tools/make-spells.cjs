// Run from the game root. Original synthesis, milliseconds and Hz, 48 kHz stereo.
const { execFileSync } = require('node:child_process')
const { mkdirSync, writeFileSync } = require('node:fs')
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

const dir = 'public/audio/spells'
mkdirSync(dir, { recursive: true })
const tau = 2 * Math.PI

function render(name, serial, ms, score, target = .049) {
  let seed = serial
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const dry = new Float32Array(ms * 48)

  // Layer a half-cosine attack with a freely ringing decay.
  function layer(start, rise, decay, gain, voice) {
    const offset = Math.round(start * 48)
    for (let i = offset; i < dry.length; i++) {
      const t = (i - offset) / 48
      if (t > rise + decay * 8) break
      const env = t < rise ? .5 - .5 * Math.cos(Math.PI * t / rise) : Math.exp((rise - t) / decay)
      dry[i] += env * gain * voice(t)
    }
  }
  function tone(start, rise, decay, gain, hz, bend = 0, glide = 35) {
    const phase = random() * tau
    layer(start, rise, decay, gain, t => {
      const cycles = hz * (t - bend * glide * Math.exp(-t / glide)) / 1000
      return Math.sin(phase + tau * cycles)
    })
  }
  // Sweep the breath's upper cutoff as the spell leaves the hand.
  function air(start, rise, decay, gain, low, high, end = high) {
    let fast = 0, slow = 0, smooth = 0
    layer(start, rise, decay, gain, t => {
      const hz = end + (high - end) * Math.exp(-t / 78)
      fast += (1 - Math.exp(-tau * hz / 48000)) * (random() - .5 - fast)
      smooth += (1 - Math.exp(-tau * hz / 48000)) * (fast - smooth)
      slow += (1 - Math.exp(-tau * low / 48000)) * (smooth - slow)
      return smooth - slow
    })
  }
  score({ tone, air, random })

  // Short, independent room reflections keep the direct sound centered.
  const stereo = new Float32Array(dry.length * 2)
  let power = 0
  for (let channel = 0; channel < 2; channel++) {
    const wet = new Float32Array(dry.length)
    for (let tap = 0; tap < 48; tap++) {
      const delay = Math.round((12 + (tap + random()) * 4) * 48)
      const gain = (random() < .5 ? -1 : 1) * .126 * Math.exp(-delay / 3960)
      for (let i = delay; i < dry.length; i++) wet[i] += dry[i - delay] * gain
    }
    let room = 0
    for (let i = 0; i < dry.length; i++) {
      room += .38 * (wet[i] - room)
      const sample = (dry[i] + room) * Math.min(1, i / 240, (dry.length - 1 - i) / 3840)
      stereo[2*i+channel] = sample
      power += sample * sample
    }
  }
  const gain = target / Math.sqrt(power / stereo.length)
  const mixed = stereo.map(x => .39 * Math.tanh(x * gain / .39))
  writeFileSync(dir + '/' + name + '.ogg', encode(mixed, serial))
}

render('cast-arcane', 105, 590, ({ tone, air }) => {
  air(0, 137, 58, 3, 270, 600, 2500)
  for (const hz of [294, 441, 588, 884]) {
    tone(0, 126, 22, .13, hz, -.48, 77)
    tone(142, 4, 82, .21, hz, .11, 13)
  }
  tone(136, 9, 48, .33, 147, 1.6)
})

render('cast-fire', 106, 520, ({ tone, air, random }) => {
  air(0, 124, 28, 3.4, 190, 440, 2800)
  air(135, 12, 68, 12, 107, 1550, 280)
  tone(138, 9, 47, .32, 119, 1.85)
  for (let i = 0; i < 21; i++) {
    const at = 25 + random() * 205
    air(at, .5, 3, .85, 1200, 6200)
    tone(at, .7, 4, .12, 640 + random() * 1380, .76, 4)
  }
})

render('cast-ice', 107, 650, ({ tone, air, random }) => {
  air(0, 135, 58, 1.6, 760, 1220, 4300)
  air(140, 2, 14, 5, 450, 4700)
  tone(141, 2, 54, .29, 497, .34, 9)
  for (const hz of [740, 989, 1479, 1982, 2465, 2983]) {
    tone(137 + random() * 14, 1, 95, .142, hz, .024, 18)
    tone(26 + random() * 193, 1, 35, .11, hz * 1.41)
  }
}, .041)

render('cast-storm', 108, 580, ({ tone, air }) => {
  air(0, 121, 78, 5, 135, 490, 1050)
  for (const at of [128, 141, 146, 162]) air(at, .6, 6, 3.9, 400, 5900)
  air(139, 10, 69, 15, 82, 1070, 190)
  for (const hz of [88, 117, 161, 208]) tone(140, 4, 60, .36, hz, 1.6, 17)
})

render('cast-venom', 109, 495, ({ tone, air, random }) => {
  air(0, 132, 81, 2, 950, 1160, 4400)
  for (let i = 0; i < 19; i++) {
    tone(35 + random() * 180, 2, 9, .15, 440 + 900 * random(), -.59, 8)
  }
  tone(134, 5, 24, .52, 647, -.71, 24)
  tone(149, 4, 23, .28, 1060, -.68, 11)
  air(143, 4, 48, 4, 240, 1570, 590)
})

render('cast-hex', 110, 645, ({ tone, air }) => {
  air(0, 142, 53, 3, 185, 2070, 480)
  for (const hz of [193, 201, 285, 406, 518, 825, 1262]) {
    tone(0, 146, 11, .145, hz, .12, 71)
    tone(143, 6, 79, .184, hz * .77, .3, 29)
  }
})

render('cast-heal', 111, 930, ({ tone, air }) => {
  air(0, 140, 118, 2, 280, 470, 2280)
  for (const [at, hz] of [[0,392], [76,494], [146,587], [218,784]]) {
    tone(at, 7, 165, .23, hz)
    tone(at, 11, 127, .09, hz * 2.006)
    tone(at, 3, 62, .055, hz * 3.91)
    tone(at, 93, 139, .12, hz * .5, -.08)
  }
})

render('cast-ward', 112, 820, ({ tone, air }) => {
  air(0, 148, 121, 3.2, 260, 2450, 540)
  for (const hz of [165, 247, 330, 495, 660, 990]) {
    tone(0, 155, 131, .16, hz, -.24)
    tone(55, 142, 129, .097, hz * 1.009)
  }
  tone(139, 8, 84, .33, 110, 1.23)
})

render('cast-warning', 113, 420, ({ tone, air }) => {
  air(0, 235, 69, 4.8, 130, 410, 1290)
  for (const hz of [110, 118, 164, 222, 311, 453]) {
    tone(0, 237, 61, .17, hz, -.36, 158)
  }
}, .041)

// Shared rough throat, tightening on the inhale and relaxing on the roar.
function throat({ tone, air, random }, rise, decay, bend) {
  for (let h = 1; h <= 12; h++) {
    const hz = h * 104
    const gain = (h === 4 || h === 8 ? .63 : .38) / Math.sqrt(h)
    for (const detune of [-.036, 0, .042]) {
      tone(0, rise, decay, gain, hz * (1 + detune), bend, 151)
    }
  }
  for (let i = 0; i < 21; i++) {
    const at = 9 + i * 15 + random() * 6
    air(at, 2, 6, 1.6, 240, 1560)
  }
}

render('hound-inhale', 114, 510, score => {
  throat(score, 246, 56, -.31)
  score.air(0, 292, 37, 4, 290, 950, 3640)
}, .045)

render('hound-fire', 115, 690, score => {
  throat(score, 33, 105, .58)
  score.air(0, 23, 151, 14, 112, 2480, 540)
  score.air(17, 90, 123, 3, 780, 4540, 1630)
  for (let i = 0; i < 34; i++) score.air(20 + score.random() * 360, 1, 4, 1.4, 1220, 5620)
})
