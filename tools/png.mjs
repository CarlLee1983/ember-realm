/** 離線烘焙用的最小 PNG 讀寫。 */
import { readFileSync } from 'node:fs'
import { deflateSync, inflateSync } from 'node:zlib'

export function readPng(path) {
  const file = readFileSync(path), idat = []
  let w = 0, h = 0, n = 4
  for (let p = 8; p < file.length;) {
    const length = file.readUInt32BE(p), type = file.toString('ascii', p + 4, p + 8), data = file.subarray(p + 8, p + 8 + length)
    if (type === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4); n = data[9] === 6 ? 4 : 3
      if (data[8] !== 8 || data[12] || (data[9] !== 2 && data[9] !== 6)) throw new Error('只讀 8 位元 RGB/RGBA：' + path)
    }
    if (type === 'IDAT') idat.push(data)
    p += 12 + length
  }
  const raw = inflateSync(Buffer.concat(idat)), px = Buffer.alloc(w * h * n), s = w * n
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (s + 1)]
    for (let i = 0; i < s; i++) {
      const a = i >= n ? px[y * s + i - n] : 0, b = y ? px[(y - 1) * s + i] : 0, c = y && i >= n ? px[(y - 1) * s + i - n] : 0
      const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c)
      const guess = filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : filter === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0
      px[y * s + i] = (raw[y * (s + 1) + 1 + i] + guess) & 255
    }
  }
  return { w, h, n, px }
}

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = bytes => { let c = 0xffffffff; for (const v of bytes) c = crcTable[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
export function png(w, h, rgba) {
  const raw = Buffer.alloc(h * (w * 4 + 1)), s = w * 4
  for (let y = 0; y < h; y++) {
    raw[y * (s + 1)] = 2
    for (let i = 0; i < s; i++) raw[y * (s + 1) + 1 + i] = (rgba[y * s + i] - (y ? rgba[(y - 1) * s + i] : 0)) & 255
  }
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length)
    out.writeUInt32BE(data.length, 0); out.write(type, 4); data.copy(out, 8)
    out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length)
    return out
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}
