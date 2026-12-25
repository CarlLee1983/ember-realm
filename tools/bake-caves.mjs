/**
 * 離線烘焙天然洞窟的岩壁。重跑：node tools/bake-caves.mjs（需要 cwebp）。
 * 形狀與配置讀 src/render/cave-shape.ts 與 src/data/caves.ts，和遊戲、測試同一份。
 * 每個世界像素只留最靠鏡頭的那層岩石，依岩石所在的斜向列（x+y）分片，遊戲才能讓岩壁與角色依深度互相遮擋。
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createServer } from 'vite'
import { png, readPng } from './png.mjs'

const root = new URL('..', import.meta.url).pathname
const vite = await createServer({ root, configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' })
const load = path => vite.ssrLoadModule(path)
const { world } = await load('/src/data/world.ts')
const { caveFloors, caveChunk, caveScale, groundDensity, shadeStep } = await load('/src/data/caves.ts')
const { noise, clamp, smooth } = await load('/src/render/cave-shape.ts')
const { caveRock, crest, deepTexel } = await load('/src/render/cave-rock.ts')
const { caveSignature } = await load('/src/render/cave-signature.ts')
const { project } = await load('/src/render/iso.ts')

/** 貼圖縮成 512 後鏡射取樣，接縫才看不出來。 */
function texture(path) {
  const s = readPng(path), k = s.w / 512, data = new Float32Array(512 * 512 * 3)
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) for (let c = 0; c < 3; c++) {
    let v = 0, n = 0
    for (let j = Math.floor(y * s.h / 512); j < (y + 1) * s.h / 512; j++) for (let i = Math.floor(x * k); i < (x + 1) * k; i++) { v += s.px[(j * s.w + i) * s.n + c]; n++ }
    data[(y * 512 + x) * 3 + c] = v / n
  }
  return data
}
const fold = v => { const m = ((v % 1024) + 1024) % 1024; return Math.min(511, m < 512 ? m : 1023 - m) | 0 }
const source = root + 'art-source/dungeon-cave/'
const rockTexture = texture(source + 'rock.png'), groundTexture = texture(source + 'ground.png')
const rgb = [0, 0, 0]
function sample(data, u, v, weight) {
  const i = (fold(v) * 512 + fold(u)) * 3
  rgb[0] += data[i] * weight; rgb[1] += data[i + 1] * weight; rgb[2] += data[i + 2] * weight
}

const out = root + 'public/detail/caves/'
const scratch = mkdtempSync(tmpdir() + '/ember-caves-')
function webp(path, width, height, rgba, options = []) {
  writeFileSync(scratch + '/in.png', png(width, height, rgba))
  execFileSync('cwebp', ['-quiet', '-q', '84', '-alpha_q', '90', ...options, scratch + '/in.png', '-o', path])
}

/**
 * 把邊緣顏色往透明像素推出幾圈。有損壓縮的色度以 2×2 以上為一塊，透明處若是黑的，
 * 切片邊緣那一排會被染灰，拼起來就是一條細線。
 */
function bleed(width, height, rgba) {
  const filled = new Uint8Array(width * height)
  for (let k = 0; k < filled.length; k++) filled[k] = rgba[k * 4 + 3] ? 1 : 0
  for (let pass = 0; pass < 8; pass++) {
    const next = []
    for (let k = 0; k < filled.length; k++) {
      if (filled[k]) continue
      const x = k % width
      const from = [x > 0 ? k - 1 : -1, x < width - 1 ? k + 1 : -1, k - width, k + width].find(n => filled[n] === 1)
      if (from === undefined) continue
      rgba.copyWithin(k * 4, from * 4, from * 4 + 3)
      next.push(k)
    }
    for (const k of next) filled[k] = 1
  }
  return rgba
}

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

/** 排序切片的直欄寬（圖檔像素）：切太寬空白多，切太細圖片數多。 */
const slab = 96

/** 暗岩底圖的亮度：和岩壁沒入深處時壓到的亮度相近。 */
const deepLight = .32
/** 土路圖每格的取樣數。 */
const roadSamples = 8

/** 主路踩白的土：格線平面的半透明圖，邊緣用雜訊打散，兩旁散幾顆碎石。 */
function road(map) {
  const width = map.width * roadSamples, height = map.height * roadSamples
  const rgba = new Uint8Array(width * height * 4)
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    const x = (i + .5) / roadSamples - .5, y = (j + .5) / roadSamples - .5
    let near = 0, all = 0
    for (let cy = Math.round(y) - 2; cy <= Math.round(y) + 2; cy++) for (let cx = Math.round(x) - 2; cx <= Math.round(x) + 2; cx++) {
      const weight = Math.exp(-((cx - x) ** 2 + (cy - y) ** 2) / .5)
      all += weight
      if (map.terrain[cy]?.[cx] === 'road') near += weight
    }
    if (near === 0) continue
    const f = near / all + (noise(x * 1.2, y * 1.2) - .5) * .5 + (noise(x * 3.3 + 11, y * 3.3) - .5) * .3 + (noise(x * 9, y * 9 + 3) - .5) * .12
    const pebble = f > .12 && f < .45 && noise(x * 7 + 5, y * 7) > .76
    const grain = .85 + .3 * noise(x * 5, y * 5)
    rgba.set([206 * grain, 176 * grain, 128 * grain, 255 * (pebble ? .34 : .36 * smooth(.25, .8, f))], (j * width + i) * 4)
  }
  return rgba
}

/** 火盆光暈的半徑、不透明度與比基色亮多少；和 `cave.ts` 鋪在地上的兩圈一致。 */
const pools = [[140, .38, 0], [58, .3, 40]]

function bake(id) {
  const map = world.maps[id], floor = caveFloors[id]
  const southExit = map.portals.some(({ at }) => at.y === map.height - 1)
  const rock = caveRock(map, id)
  const { height: H, wide } = rock
  const [glowR, glowG, glowB] = floor.glow
  const dir = out + id + '/'
  mkdirSync(dir, { recursive: true })

  // 執行時鋪地面的貼圖：鏡射成無縫的 1024 見方，色調在這裡乘好。
  const tile = new Uint8Array(1024 * 1024 * 4)
  for (let y = 0; y < 1024; y++) for (let x = 0; x < 1024; x++) {
    const i = (fold(y) * 512 + fold(x)) * 3, k = (y * 1024 + x) * 4
    for (let c = 0; c < 3; c++) tile[k + c] = clamp(groundTexture[i + c] * floor.ground[c], 0, 255)
    tile[k + 3] = 255
  }
  webp(dir + 'ground.webp', 1024, 1024, tile)

  // 實心深處的底圖：同一張岩石壓得很暗，岩壁外緣淡到它。
  const deep = new Uint8Array(512 * 512 * 4)
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
    const i = (fold(y * 2) * 512 + fold(x * 2)) * 3, k = (y * 512 + x) * 4
    for (let c = 0; c < 3; c++) deep[k + c] = clamp(rockTexture[i + c] * floor.rock[c] * deepLight, 0, 255)
    deep[k + 3] = 255
  }
  webp(dir + 'deep.webp', 512, 512, deep)
  webp(dir + 'road.webp', map.width * roadSamples, map.height * roadSamples, road(map))

  /** 暗岩背景在這個世界座標點的顏色（含火盆光暈），寫進 behind。 */
  const behind = [0, 0, 0]
  const lights = floor.braziers.map(([x, y]) => project({ x, y }))
  function backdrop(sx, sy) {
    const { u, v } = deepTexel(sx, sy)
    const k = (((Math.floor(v) % 512) + 512) % 512 * 512 + ((Math.floor(u) % 512) + 512) % 512) * 4
    for (let c = 0; c < 3; c++) behind[c] = deep[k + c]
    for (const at of lights) {
      const d = Math.hypot(sx - at.x, (sy - at.y) / .55)
      for (const [radius, alpha, lift] of pools) {
        if (d >= radius) continue
        // 畫布漸層到 'transparent' 不做預乘：顏色和不透明度一起往黑色衰減。
        const fade = 1 - d / radius, a = alpha * fade
        for (let c = 0; c < 3; c++) behind[c] += a * fade * Math.min(255, floor.glow[c] + (c ? lift : 0)) * (1 - behind[c] / 255)
      }
    }
  }

  function paint({ x, y, z }) {
    const e = .05, h = H(x, y)
    const face = h - z > 1.6
    let nx = -(H(x + e, y) - H(x - e, y)) / (2 * e) / 38, ny = -(H(x, y + e) - H(x, y - e)) / (2 * e) / 38, nz = face ? .05 : 1
    const len = Math.hypot(nx, ny, nz) || 1
    nx /= len; ny /= len; nz /= len
    const wx = Math.abs(nx) ** 3, wy = Math.abs(ny) ** 3, wz = nz ** 3, ws = wx + wy + wz || 1
    const rubble = nz > .8 && h < 7
    const k = 4.4, t = rubble ? groundDensity : k
    rgb[0] = rgb[1] = rgb[2] = 0
    sample(rubble ? groundTexture : rockTexture, x * 32 * t, y * 32 * t, wz / ws)
    if (wx) sample(rockTexture, y * 32 * k, -z * k, wx / ws)
    if (wy) sample(rockTexture, x * 32 * k, -z * k, wy / ws)
    // 朝左下與朝右下的兩個牆面亮度不同，轉角才讀得出來；岩頂比牆面略亮。
    const lit = .68 + .34 * nz + .5 * Math.max(0, ny * .8 - nx * .1) + .18 * Math.max(0, nx)
    let warm = 0
    for (const [bx, by] of floor.braziers) {
      const dx = bx - x, dy = by - y, dz = (30 - z) / 38, dd = dx * dx + dy * dy + dz * dz
      if (dd > 30) continue
      const d = Math.sqrt(dd) || 1, facing = .25 + .75 * clamp((nx * dx + ny * dy + nz * dz) / d + .15)
      warm += 1.7 * facing / (1 + dd * .55) * (1 - dd / 30)
    }
    // 牆腳壓暗做出接地感；往實心深處漸漸沒入黑暗。
    let ao = .55 + .45 * smooth(0, 24, z)
    if (h > 20 && z > 24) ao *= 1 - .78 * smooth(.72, .96, wide(x, y))
    const [tr, tg, tb] = floor.rock
    rgb[0] *= (lit * .92 + warm * glowR / 255) * ao * tr
    rgb[1] *= (lit * .93 + warm * glowG / 255) * ao * tg
    rgb[2] *= (lit * 1.0 + warm * glowB / 255) * ao * tb
  }

  const { left, right, top, bottom } = rock.bounds

  // ---- 地面陰影圖：牆腳的暗部與實心深處 ----
  const shadeW = Math.ceil((right - left) / shadeStep), shadeH = Math.ceil((bottom - top) / shadeStep)
  const dark = new Uint8Array(shadeW * shadeH * 4)
  const half = shadeStep / 2
  for (let j = 0; j < shadeH; j++) for (let i = 0; i < shadeW; i++) {
    const sx = left + (i + .5) * shadeStep, sy = top + (j + .5) * shadeStep
    let a = rock.shade(sx, sy)
    // 雙線性縮放貼上時，岩壁輪廓旁的亮地會拉低淡出岩壁底下的遮罩；未滿 1 時補取四角最大值。
    if (a < 1) a = Math.max(a, rock.shade(sx - half, sy - half), rock.shade(sx + half, sy - half), rock.shade(sx - half, sy + half), rock.shade(sx + half, sy + half))
    // 遊戲只取 alpha 當遮罩，蓋上的是暗岩底圖。
    dark[(j * shadeW + i) * 4 + 3] = Math.round(a * 255)
  }
  writeFileSync(dir + 'shade.png', png(shadeW, shadeH, dark))

  // ---- 岩壁圖塊 ----
  const size = caveChunk * caveScale, edge = size + 2
  const colors = new Uint8Array(edge * edge * 4), rows = new Int16Array(edge * edge)
  const chunks = {}
  for (let cy = Math.floor(top / caveChunk); cy * caveChunk < bottom; cy++) for (let cx = Math.floor(left / caveChunk); cx * caveChunk < right; cx++) {
    // 多取一圈像素，相鄰圖塊疊住 1px 才不會露縫。
    rows.fill(-32768)
    colors.fill(0)
    // 會遮住角色的像素另外依列切片；鍵是「列號,直欄」。
    const boxes = new Map()
    let base
    const grow = (box, i, j) => { box.x0 = Math.min(box.x0, i); box.x1 = Math.max(box.x1, i); box.y1 = j }
    for (let j = 0; j < edge; j++) for (let i = 0; i < edge; i++) {
      const sx = cx * caveChunk + (i - .5) / caveScale, sy = cy * caveChunk + (j - .5) / caveScale
      const hit = rock.pixel(sx, sy)
      if (!hit) continue
      const { row } = hit
      // 走向南緣出口的牆淡進暗岩底色，收尾處看起來是沒入黑暗。
      const solid = hit.solid * (southExit ? 1 - smooth(map.height - 2.6, map.height - .6, hit.y) : 1) *
        // 實心深處被硬壓低的岩石比淡出高度矮，不另外淡掉就剩一圈亮邊浮在暗岩上。
        (rock.lowered(hit.x, hit.y) ? 1 - smooth(.75, .9, wide(hit.x, hit.y)) : 1)
      // 石磚地面上沒有暗岩可墊：岩石在淡到一半的地方收掉，不畫出一塊塊暗色。
      if (hit.backed ? solid < .05 && !hit.standing : solid < .5) continue
      paint(hit)
      // 淡出的部分直接墊上背景色：底圖和切片是同一個顏色，拼起來沒有邊，角色的腳也不會露在岩頂上。
      backdrop(sx, sy)
      const k = j * edge + i
      const fill = hit.backed ? 1 - solid : 0
      for (let c = 0; c < 3; c++) colors[k * 4 + c] = clamp(rgb[c] * (1 - fill) + behind[c] * fill, 0, 255)
      colors[k * 4 + 3] = 255
      if (!base) base = { x0: i, x1: i, y0: j, y1: j }
      else grow(base, i, j)
      if (!hit.standing) continue
      rows[k] = row
      const key = row + ',' + Math.floor(i / slab)
      const box = boxes.get(key)
      if (!box) boxes.set(key, { row, x0: i, x1: i, y0: j, y1: j })
      else grow(box, i, j)
    }
    if (!base && !boxes.size) continue
    const pad = box => {
      const x = Math.max(0, box.x0 - 1), y = Math.max(0, box.y0 - 1)
      return { ...box, x, y, w: Math.min(edge, box.x1 + 2) - x, h: Math.min(edge, box.y1 + 2) - y, u: 0, v: 0 }
    }
    // 底圖（列號 null）放所有岩石，切片只放會遮住角色的部分。
    const crops = [...(base ? [pad({ ...base, row: null })] : []), ...[...boxes.values()].map(pad).sort((a, b) => b.h - a.h)]
    const width = 1024
    let u = 0, v = 0, shelf = 0
    for (const c of crops) {
      if (u + c.w > width) { u = 0; v += shelf + 2; shelf = 0 }
      c.u = u; c.v = v; u += c.w + 2; shelf = Math.max(shelf, c.h)
    }
    const atlasH = v + shelf, atlas = new Uint8Array(width * atlasH * 4)
    for (const c of crops) for (let j = c.y; j < c.y + c.h; j++) for (let i = c.x; i < c.x + c.w; i++) {
      const k = j * edge + i
      if (c.row !== null && rows[k] !== c.row && ![k - 1, k + 1, k - edge, k + edge].some(n => rows[n] === c.row && rows[k] > c.row)) continue
      atlas.set(colors.subarray(k * 4, k * 4 + 4), ((c.v + j - c.y) * width + c.u + i - c.x) * 4)
    }
    const key = cx + '_' + cy
    webp(dir + key + '.webp', width, atlasH, bleed(width, atlasH, atlas), ['-exact', '-sharp_yuv'])
    chunks[key] = { width, height: atlasH, rows: crops.map(({ row, u, v, w, h, x, y }) => ({ row, u, v, w, h, x: x - 1, y: y - 1 })) }
  }
  return { signature: caveSignature(map, id), shade: [left, top, shadeW * shadeStep, shadeH * shadeStep], chunks }
}

const art = Object.keys(caveFloors).map(id => {
  const started = Date.now()
  const floor = bake(id)
  const files = readdirSync(out + id)
  console.log(id, ((Date.now() - started) / 1000).toFixed(0) + 's', files.length + ' files')
  return [id, floor]
})
writeFileSync(root + 'src/data/cave-art.ts', `/** 由 tools/bake-caves.mjs 產生，請勿手改。 */
import type { CaveId } from './caves'

export interface CaveSlice {
  /** 斜向列；null 是墊在最底下的整塊岩石。 */
  readonly row: number | null
  /** 在圖集裡的位置與大小（圖檔像素）。 */
  readonly u: number
  readonly v: number
  readonly w: number
  readonly h: number
  /** 在圖塊裡的位置（圖檔像素）。 */
  readonly x: number
  readonly y: number
}

export interface CaveArt {
  readonly signature: string
  /** 地面陰影圖鋪的世界範圍：左、上、寬、高。 */
  readonly shade: readonly [number, number, number, number]
  /** 鍵是 "cx_cy"；width、height 是圖集尺寸。 */
  readonly chunks: Readonly<Record<string, { readonly width: number; readonly height: number; readonly rows: readonly CaveSlice[] }>>
}

export const caveArt: Readonly<Record<CaveId, CaveArt>> = {
${art.map(([id, floor]) => `  ${id}: {
    signature: '${floor.signature}',
    shade: [${floor.shade.join(', ')}],
    chunks: {
${Object.entries(floor.chunks).map(([key, chunk]) => `      '${key}': { width: ${chunk.width}, height: ${chunk.height}, rows: ${JSON.stringify(chunk.rows).replace(/"(\w+)":/g, '$1:')} },`).join('\n')}
    },
  },`).join('\n')}
}
`)
rmSync(scratch, { recursive: true, force: true })
await vite.close()
