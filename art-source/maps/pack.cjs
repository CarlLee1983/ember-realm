const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const { mkdirSync, readFileSync, realpathSync } = require('node:fs')
const { join } = require('node:path')

const dest = process.argv[2]
if (!dest) throw new Error('請指定輸出目錄')
mkdirSync(dest, { recursive: true })
if (realpathSync(dest) === __dirname) throw new Error('輸出不得覆蓋原圖目錄')

function rgb(path) {
  return execFileSync('magick', [path, '-depth', '8', 'rgb:-'], { maxBuffer: 6_000_000 })
}

for (const line of readFileSync(join(__dirname, 'sources.sha256'), 'utf8').trim().split('\n')) {
  const [hash, name] = line.split('  ')
  const src = join(__dirname, name), out = join(dest, name)
  if (createHash('sha256').update(readFileSync(src)).digest('hex') !== hash) throw new Error(name + ' 原圖 SHA-256 不符')
  const [w, h, x, y] = ['field.png', 'marsh.png', 'canyon.png'].includes(name)
    ? [575, 275, 647, 313] : [792, 356, 486, 239]
  execFileSync('magick', [src, '-crop', `${w}x${h}+${x}+${y}`, '+repage', '-strip', 'PNG24:' + out])

  // 獨立從完整圖逐列比對，包含取景四周的插值邊界。
  const original = rgb(src), packed = rgb(out)
  if (packed.length !== w * h * 3) throw new Error(name + ' 像素數不符')
  for (let row = 0; row < h; row++) {
    const start = ((row + y) * 1792 + x) * 3
    const expected = original.subarray(start, start + w * 3)
    if (!expected.equals(packed.subarray(row * w * 3, (row + 1) * w * 3))) throw new Error(name + ' 第 ' + row + ' 列 RGB 不符')
  }
  console.log(name, w, h, 'RGB OK')
}
