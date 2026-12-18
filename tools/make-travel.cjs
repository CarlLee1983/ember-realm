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

function render(name, root, serial) {
  let seed = serial
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const dry = new Float32Array(624 * 48)
  // Signed decay reverses the envelope and pitch sweep into the portal.
  // A driven resonator supplies air and friction, a free oscillator the ringing modes.
  function layer(start, hz, decay, gain, sweep, q = 0, attack = 5) {
    const sign = Math.sign(decay)
    let phase = 0, a = 0, b = 0
    for (let i = start * 48; i >= 0 && i < dry.length; i += sign) {
      const t = Math.abs(i / 48 - start)
      const w = 2 * Math.PI * hz / 48000 * (1 + sweep * Math.exp(-t / 35))
      phase += w
      if (q) {
        const r = Math.exp(-w / (2 * q))
        const x = r * a + Math.sqrt(1 - r * r) * (random() * 2 - 1)
        const y = r * b
        a = x * Math.cos(w) - y * Math.sin(w)
        b = y * Math.cos(w) + x * Math.sin(w)
      }
      dry[i] += gain * (q ? b : Math.sin(phase)) * Math.exp(-t / Math.abs(decay)) * Math.min(1, t / attack)
    }
  }
  layer(168, root * 2, -70, .78, 1.6, 2, 18)
  layer(170, root, -59, .28, .49, 0, 12)
  layer(170, root / 2, 52, .77, .83)
  layer(170, root * 3, 93, .91, 1.1, 1.3)
  layer(170, root, 108, .44, .012)
  if (name === 'recall') {
    // A paper whisper opening into glassy ripples.
    layer(132, 2450, -43, .28, -.41, 1)
    for (let i = 0; i < 9; i++) {
      layer(170 + i * 16, root * [2, 3, 4.01, 5.98][i % 4], 52, .29 / (1 + i * .35), -.055)
    }
  } else if (name === 'hearth') {
    // A paired metal resonance folds back on itself.
    for (const ratio of [2, 2.024, 3.01, 5.07]) {
      layer(151, root * ratio, -62, .25 / ratio, -.01)
      layer(170, root * ratio, 148, .60 / ratio, .003)
    }
  } else {
    // Low stone resonance with a second, more distant impact.
    layer(168, 92, -65, .48, .4, 4)
    layer(170, 73, 91, .58, .28)
    layer(225, 167, 81, .76, .48, 3)
    layer(177, 436, 130, .19, -.016)
  }

  const stereo = new Float32Array(dry.length * 2)
  let peak = 0
  for (let channel = 0; channel < 2; channel++) {
    // Independent damped reflections around a centered direct signal.
    const wet = new Float32Array(dry.length)
    for (let tap = 0; tap < 40; tap++) {
      const ms = 11 + (tap + random()) * 5
      const delay = Math.round(ms * 48)
      const gain = (random() < .5 ? -1 : 1) * .14 * Math.exp(-ms / 84)
      for (let i = delay; i < dry.length; i++) wet[i] += dry[i - delay] * gain
    }
    let room = 0
    for (let i = 0; i < dry.length; i++) {
      room += .27 * (wet[i] - room)
      const fade = Math.min(1, i / 576, (dry.length - 1 - i) / 2880)
      const sample = (dry[i] + room) * fade
      stereo[2 * i + channel] = sample
      peak = Math.max(peak, Math.abs(sample))
    }
  }
  writeFileSync('public/audio/' + name + '.ogg', encode(stereo.map(x => x * .49 / peak), serial))
}

render('recall', 293, 101)
render('hearth', 220, 102)
render('waystone', 146, 103)
