import { expect, test, type Page } from '@playwright/test'
import { landing } from '../src/core/test-places'
import { loadSave, wardenSave } from './support'

/** 混用樓層的地面是石磚樓層的鋪法再蓋上洞窟那一區，只有場景裡畫得出來。 */
const enterCrypt = (page: Page) => loadSave(page, wardenSave({ player: { mapId: 'crypt', ...landing('foundry', 'crypt') } }))
const enterShaft = (page: Page) => loadSave(page, wardenSave({ player: { mapId: 'shaft', ...landing('mine', 'shaft') } }))

/**
 * 在瀏覽器裡照遊戲的鋪法合成每一塊圖塊（地面含光暈、底圖、切片），找兩種接縫：
 * 切片只是把同一片岩石拆開排深度，所以要和「只有底圖、相鄰圖塊不重疊」看起來一樣；
 * 岩石淡完的地方，圖塊蓋到與沒蓋到的兩邊都要和地面同色。
 * 門檻是實心岩石內部、沒有任何邊界處的最大差異（壓縮雜訊）。
 */
for (const [label, ids, mixedId, enter] of [
  ['地城', ['dungeon', 'foundry', 'crypt'] as const, 'crypt', enterCrypt],
  ['礦坑', ['mine', 'shaft'] as const, 'shaft', enterShaft],
] as const) {
test(`${label}岩壁切片與圖塊邊界看不出接縫`, async ({ page }) => {
  test.setTimeout(400_000)
  await enter(page)
  const report = await page.evaluate(async ({ ids, mixedId }) => {
    const load = (path: string) => import(/* @vite-ignore */ path)
    const { paintCaveGround, groundTiles } = await load('/src/render/cave.ts') as typeof import('../src/render/cave')
    const { caveArt } = await load('/src/data/cave-art.ts') as typeof import('../src/data/cave-art')
    const { caveChunk, caveScale } = await load('/src/data/caves.ts') as typeof import('../src/data/caves')
    const { world } = await load('/src/data/world.ts') as typeof import('../src/data/world')
    const { caveRock } = await load('/src/render/cave-rock.ts') as typeof import('../src/render/cave-rock')
    const image = async (url: string) => { const img = new Image(); img.src = url; await img.decode(); return img }
    const margin = 8, side = (caveChunk + margin * 2) * caveScale
    const context = () => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = side
      return canvas.getContext('2d', { willReadFrequently: true })!
    }
    const luma = (ctx: CanvasRenderingContext2D) => {
      const { data } = ctx.getImageData(0, 0, side, side)
      return Float32Array.from({ length: side * side }, (_, i) => .2126 * data[i * 4]! + .7152 * data[i * 4 + 1]! + .0722 * data[i * 4 + 2]!)
    }
    const alpha = (ctx: CanvasRenderingContext2D) => {
      const { data } = ctx.getImageData(0, 0, side, side)
      return Uint8Array.from({ length: side * side }, (_, i) => data[i * 4 + 3]!)
    }
    const result: Record<string, unknown> = {}
    for (const id of ids) {
      const shared = Object.fromEntries(await Promise.all(['ground.webp', 'deep.webp', 'shade.png', 'road.webp']
        .map(async file => [file.split('.')[0]!, await image('/detail/caves/' + id + '/' + file)] as const)))
      const scene = { textures: { get: (key: string) => ({ getSourceImage: () => shared[key.split('-')[1]!] }) } }
      const chunks = caveArt[id].chunks
      const atlases = new Map(await Promise.all(Object.keys(chunks).map(async key => [key, await image('/detail/caves/' + id + '/' + key + '.webp')] as const)))
      // 鏡頭到得了的範圍，以外的像素不會出現在畫面上。
      const tiles = groundTiles(world.maps[id]!)
      const view = { left: Math.min(...tiles.map(t => t.left)), top: Math.min(...tiles.map(t => t.top)), right: Math.max(...tiles.map(t => t.right)), bottom: Math.max(...tiles.map(t => t.bottom)) }
      // 每一種量法各記最大值與位置：seam 是 8×8 平均，line 是 1×16 的直線或橫線，fade 是岩石淡完處圖塊邊界兩側對地面的 8×8 平均；
      // Natural 結尾是實心岩石內部沒有接縫的地方。
      const worst = { seam: [0, ''], seamNatural: [0, ''], line: [0, ''], lineNatural: [0, ''], fade: [0, ''] } as Record<string, [number, string]>
      const rk = caveRock(world.maps[id]!, id)
      let fadeWindows = 0
      const note = (name: string, value: number, at: string) => { if (value > worst[name]![0]) worst[name] = [value, at] }
      for (const key of Object.keys(chunks)) {
        const [cx, cy] = key.split('_').map(Number) as [number, number]
        const left = cx * caveChunk - margin, top = cy * caveChunk - margin
        const near = [-1, 0, 1].flatMap(dy => [-1, 0, 1].map(dx => [cx + dx, cy + dy] as const)).filter(([x, y]) => chunks[x + '_' + y])
        const pieces = near.flatMap(([x, y]) => chunks[x + '_' + y]!.rows.map(slice => ({ ...slice, cx: x, cy: y, atlas: atlases.get(x + '_' + y)! })))
        const draw = (ctx: CanvasRenderingContext2D, p: (typeof pieces)[number]) =>
          ctx.drawImage(p.atlas, p.u, p.v, p.w, p.h, p.cx * caveChunk + p.x / caveScale, p.cy * caveChunk + p.y / caveScale, p.w / caveScale, p.h / caveScale)
        const world2canvas = (ctx: CanvasRenderingContext2D) => { ctx.setTransform(caveScale, 0, 0, caveScale, -left * caveScale, -top * caveScale) }
        const area = { left, top, right: left + caveChunk + margin * 2, bottom: top + caveChunk + margin * 2 }
        const mixed = id === mixedId ? window.__ember!.groundCanvas(area)! : undefined
        const ground = () => {
          const ctx = context()
          if (mixed) ctx.drawImage(mixed, 0, 0)
          world2canvas(ctx)
          if (!mixed) paintCaveGround(scene as never, ctx, world.maps[id]!, id, area)
          return ctx
        }
        const base = pieces.filter(p => p.row === null), slices = pieces.filter(p => p.row !== null).sort((a, b) => a.row! - b.row!)
        const reference = ground(), shown = ground(), bare = ground(), rock = context(), cover = context(), any = context()
        for (const ctx of [reference, shown, rock, cover, any]) world2canvas(ctx)
        for (const p of base) {
          reference.save()
          reference.beginPath()
          reference.rect(p.cx * caveChunk, p.cy * caveChunk, caveChunk, caveChunk)
          reference.clip()
          draw(reference, p)
          reference.restore()
          draw(rock, p)
          draw(shown, p)
          draw(any, p)
        }
        for (const p of slices) { draw(shown, p); draw(cover, p); draw(any, p) }
        const want = luma(reference), got = luma(shown), floor = luma(bare), solid = alpha(rock), covered = alpha(cover), painted = alpha(any)
        const diff = want.map((v, i) => got[i]! - v)
        const stat = (x0: number, y0: number, w: number, h: number) => {
          let sum = 0, inside = 0, opaque = 0
          for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
            const i = y * side + x
            sum += diff[i]!
            if (covered[i]! === 255) inside++
            if (solid[i]! === 255) opaque++
          }
          const sx = left + x0 / caveScale, sy = top + y0 / caveScale
          const seen = sx >= view.left && sy >= view.top && sx + w / caveScale <= view.right && sy + h / caveScale <= view.bottom
          return { mean: seen ? Math.abs(sum / (w * h)) : 0, natural: inside === w * h && opaque === w * h }
        }
        const from = margin * caveScale, to = side - margin * caveScale
        const where = (x: number, y: number) => key + ' 世界(' + Math.round(left + x / caveScale) + ',' + Math.round(top + y / caveScale) + ')'
        for (let y = from - 4; y < to; y += 4) for (let x = from - 4; x < to; x += 4) {
          const { mean, natural } = stat(x, y, 8, 8)
          note(natural ? 'seamNatural' : 'seam', mean, where(x, y))
          let sum = 0, inside = 0
          for (let j = y; j < y + 8; j++) for (let i = x; i < x + 8; i++) {
            sum += got[j * side + i]! - floor[j * side + i]!
            if (painted[j * side + i]! > 0) inside++
          }
          // 只看跨在圖塊邊界上、而且底下的岩石已經淡完的視窗。
          const faded = () => Array.from({ length: 64 }, (_, i) => i).every(i => (rk.pixel(left + (x + i % 8 + .5) / caveScale, top + (y + (i >> 3) + .5) / caveScale)?.solid ?? 0) < .05)
          if (x >= from && y >= from && inside > 0 && inside < 64 && faded()) {
            fadeWindows++
            note('fade', Math.abs(sum / 64), where(x, y))
          }
        }
        for (let y = from - 2; y < to; y += 8) for (let x = from - 2; x < to; x++) {
          const down = stat(x, y, 1, 16), across = stat(y, x, 16, 1)
          note(down.natural ? 'lineNatural' : 'line', down.mean, where(x, y) + ' 直')
          note(across.natural ? 'lineNatural' : 'line', across.mean, where(y, x) + ' 橫')
        }
      }
      result[id] = { ...worst, fadeWindows: [fadeWindows, ''] }
    }
    return result as Record<string, Record<'seam' | 'seamNatural' | 'line' | 'lineNatural' | 'fade' | 'fadeWindows', [number, string]>>
  }, { ids, mixedId })
  console.log(label, JSON.stringify(report))
  for (const { seam, seamNatural, line, lineNatural, fade, fadeWindows } of Object.values(report)) {
    expect(seam[0]).toBeLessThanOrEqual(seamNatural[0])
    expect(line[0]).toBeLessThanOrEqual(lineNatural[0])
    expect(fadeWindows[0]).toBeGreaterThan(0)
    expect(fade[0]).toBeLessThanOrEqual(seamNatural[0])
  }
})
}

for (const [label, mapId, enter] of [['3F', 'crypt', enterCrypt], ['礦坑 2F', 'shaft', enterShaft]] as const) {
test(`${label} 混用樓層分塊畫的地面與腳下陰影，和一次畫整張相同`, async ({ page }) => {
  test.setTimeout(200_000)
  await enter(page)
  const report = await page.evaluate(async mapId => {
    const load = (path: string) => import(/* @vite-ignore */ path)
    const { groundTiles } = await load('/src/render/cave.ts') as typeof import('../src/render/cave')
    const { caveScale } = await load('/src/data/caves.ts') as typeof import('../src/data/caves')
    const { world } = await load('/src/data/world.ts') as typeof import('../src/data/world')
    const tiles = groundTiles(world.maps[mapId]!)
    const left = Math.min(...tiles.map(t => t.left)), top = Math.min(...tiles.map(t => t.top))
    const whole = window.__ember!.groundCanvas({ left, top, right: Math.max(...tiles.map(t => t.right)), bottom: Math.max(...tiles.map(t => t.bottom)) })!
    const wanted = whole.getContext('2d')!
    // 剪裁邊緣的反鋸齒在大小畫布上會差一個像素寬，所以比 8×8 平均，和切片接縫同一種量法。
    let worst = 0, at = ''
    for (const tile of tiles) {
      const piece = window.__ember!.groundCanvas(tile)!
      const got = piece.getContext('2d')!.getImageData(0, 0, piece.width, piece.height).data
      const want = wanted.getImageData((tile.left - left) * caveScale, (tile.top - top) * caveScale, piece.width, piece.height).data
      for (let y = 0; y + 8 <= piece.height; y += 8) for (let x = 0; x + 8 <= piece.width; x += 8) {
        let sum = 0
        for (let j = y; j < y + 8; j++) for (let i = (j * piece.width + x) * 4, end = i + 32; i < end; i += 4) {
          sum += Math.abs(.2126 * (got[i]! - want[i]!) + .7152 * (got[i + 1]! - want[i + 1]!) + .0722 * (got[i + 2]! - want[i + 2]!))
        }
        if (sum / 64 > worst) { worst = sum / 64; at = tile.left + ',' + tile.top + ' @' + x + ',' + y }
      }
    }
    return { tiles: tiles.length, worst, at }
  }, mapId)
  console.log(label, JSON.stringify(report))
  expect(report.tiles).toBeGreaterThan(1)
  // 剪裁邊緣的反鋸齒量到約 3.2；分塊漏畫腳下陰影量到 60。
  expect(report.worst).toBeLessThanOrEqual(4)
})
}
