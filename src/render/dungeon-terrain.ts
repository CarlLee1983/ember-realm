import type Phaser from 'phaser'
import { isWalkable, type GameMap, type Tile } from '../core/map'
import { paintHallFloor } from './hall-floor'
import { project } from './iso'
import { lightPool } from './map-decor'

// 主廳兩道獨立牆段沿用實牆占格。留空的台面仍然擋路，兩端才放火盆與器械。
export const fixtureSize = {
  lamp: 54, ore: 54, pillar: 83, statue: 76, 'watch-fire': 42, anvil: 46, 'weapon-rack': 61,
}
type Fixture = keyof typeof fixtureSize
// 以主道兩旁（x=11、12）為對稱軸，由外往內排。
const benches: { y: number; start: number; props: (Fixture | undefined)[] }[] = [
  { y: 10, start: 9, props: ['watch-fire', 'statue'] },
  { y: 26, start: 4, props: ['weapon-rack', undefined, 'anvil', undefined, 'watch-fire'] },
]
type Wall = Tile & { plinth?: boolean; prop?: Fixture; torch?: Tile; height: number; pier: boolean; edges: number }
export const underground = new Set(['dungeon', 'crypt', 'vault'])

// 礦坑與聖殿橫跨全圖的廢牆保留實際缺口，雙排牆只在前排點燈。
function partitions(map: GameMap, id: string): Wall[] {
  const walls: Wall[] = []
  for (const [y, row] of map.terrain.entries()) {
    if (row[0] !== 'ruin' || row.at(-1) !== 'ruin') continue
    for (const [x, kind] of row.entries()) {
      if (kind !== 'ruin') continue
      const front = isWalkable(map, { x, y: y + 1 })
      const right = isWalkable(map, { x: x + 1, y })
      const post = front && (right || isWalkable(map, { x: x - 1, y }))
      // 在長牆留出柱距，短牆只標缺口。礦坑的晶石沿岩頂成簇，聖殿則由石柱分段。
      const span = front && x >= 3 && x + 3 < row.length && row.slice(x - 3, x + 4).every(t => t === 'ruin')
      let prop: Fixture | undefined
      if (post) prop = id === 'mine' ? 'lamp' : 'watch-fire'
      else if (span && x % 6 === 3) prop = id === 'mine' ? 'ore' : 'pillar'
      const height = post ? 40 : prop ? 32 : 24
      walls.push({ x, y, prop, plinth: !!prop, height, pier: false, edges: (front ? 1 : 0) | (right ? 2 : 0) })
    }
  }
  return walls
}

// 只向遠側補一層邊牆，近側留給鏡頭。火盆懸在有路可走的牆面，不佔地格。
export function dungeonWalls(map: GameMap, id: string): Wall[] {
  if (id === 'mine' || id === 'temple') return partitions(map, id)
  if (!underground.has(id)) return []
  const walls: Wall[] = []
  for (let y = -1; y < map.height; y++) for (let x = -1; x < map.width; x++) {
    const faces = [{ x: x + 1, y }, { x, y: y + 1 }].filter(p => isWalkable(map,p))
    if (x < 0 || y < 0) {
      if (!faces.length) continue
    } else if (map.terrain[y][x] !== 'building') continue
    const offset = Math.min(x, 23 - x)
    const bench = id === 'dungeon' && benches.find(b =>
      b.y === y && offset >= b.start && offset < b.start + b.props.length)
    const edges = faces.reduce((bits, p) => bits | (p.x === x ? 1 : 2), 0)
    if (bench) {
      walls.push({ x, y, plinth: true, prop: bench.props[offset - bench.start], height: 24, pier: false, edges })
      continue
    }
    // 前景牆若蓋住傳送門，沿門口切低。保留實牆與碰撞，不靠玩家走近才淡出。
    const threshold = map.portals.some(({ at }) => {
      const dx = x - at.x, dy = y - at.y
      return dx + dy > 0 && dx + dy <= 4 && Math.abs(dx - dy) <= 1
    })
    if (threshold) {
      walls.push({ x, y, height: 8, pier: false, edges })
      continue
    }
    // 避開前方有牆的凹槽，壁燈的光暈才不會浮在前景牆頂上。
    const torch = faces.find(p => isWalkable(map, { x: x + 1, y: y + 1 }) &&
      isWalkable(map, { x: p.x + 1, y: p.y + 1 }) && (x + y * 3 + (p.x === x ? x * 2 : 0)) % 5 === 0 &&
      !map.portals.some(portal => Math.hypot(portal.at.x - p.x,portal.at.y - p.y) < 1.6))
    // 遠側提高天際線；內牆保留原高度，避免擋住背後的通道。
    const height = x <= 0 || y <= 0 ? 96 : 56
    const pier = faces.length === 2
    walls.push({ x, y, torch, height, pier, edges })
  }
  return walls
}

// 兩段烘焙共用地圖座標和亂數序列，石板與碎石在分段處接續。
function noise(seed: number) {
  return () => {
    seed = (Math.imul(1664525,seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function dungeonFloor(ctx: CanvasRenderingContext2D, map: GameMap, id: string, walls: Wall[]) {
  const random = noise(826)
  ctx.save()
  // 原畫保留岩面顆粒，空間外側則沉入黑暗。
  ctx.fillStyle = '#090912ea'
  const reach = 64 * (map.width + map.height)
  ctx.beginPath()
  ctx.rect(-reach,-reach,2*reach,2*reach)
  for (const p of [{x:0,y:0},{x:map.width,y:0},{x:map.width,y:map.height},{x:0,y:map.height}]) {
    const at = project(p)
    if (!p.x && !p.y) ctx.moveTo(at.x,at.y-16)
    else ctx.lineTo(at.x,at.y-16)
  }
  ctx.closePath()
  ctx.fill('evenodd')
  ctx.save()
  ctx.transform(1,.5,-1,.5,0,-16)
  ctx.fillStyle = id === 'crypt' ? '#17192375' : id === 'vault' ? '#19172983' : '#10182785'
  ctx.fillRect(0,0,map.width*32,map.height*32)
  // 交錯鋪砌的舊石板，不把通行格的邊界畫成棋盤。
  for (let y = 0; y < map.height*32; y += 16) {
    for (let x = 0; x < map.width*32;) {
      const w = Math.min(map.width*32-x,16*(1+Math.floor(random()*3)))
      const nick = 1 + random()*3
      ctx.beginPath()
      ctx.moveTo(x+nick,y)
      ctx.lineTo(x+w-1,y+.3)
      ctx.lineTo(x+w,y+2)
      ctx.lineTo(x+w-.4,y+14)
      ctx.lineTo(x+w-2,y+16)
      ctx.lineTo(x+.4,y+15.6)
      ctx.lineTo(x,y+nick)
      ctx.closePath()
      ctx.fillStyle = random() < .45 ? '#0e0c1590' : '#b9b6a259'
      ctx.globalAlpha = .1 + random()*.4
      ctx.fill()
      ctx.globalAlpha = .65
      ctx.lineWidth = 1
      ctx.strokeStyle = '#090913a6'
      ctx.stroke()
      ctx.fillStyle = '#dbd6bf42'
      ctx.fillRect(x+nick,y+.8,random()*(w-nick),.9)
      if (random() < .14) {
        ctx.beginPath()
        ctx.moveTo(x+nick,y)
        ctx.lineTo(x+w*.4,y+6)
        ctx.lineTo(x+w*.33,y+8)
        ctx.lineTo(x+w*.57,y+13)
        ctx.stroke()
      }
      x += w
    }
  }
  ctx.restore()
  paintHallFloor(ctx, map, id)
  // 用地圖外框裁掉牆外的碎石。
  ctx.beginPath()
  ctx.moveTo(0,-16)
  ctx.lineTo(map.width*32,map.width*16-16)
  ctx.lineTo((map.width-map.height)*32,(map.width+map.height)*16-16)
  ctx.lineTo(-map.height*32,map.height*16-16)
  ctx.closePath()
  ctx.clip()
  for (const wall of walls) {
    const at = project(wall)
    ctx.save()
    // 牆腳的短陰影之外，讓高牆在走道上投下更長的冷色陰影。
    const reach = wall.height * .85
    const shade = ctx.createRadialGradient(at.x, at.y + 13, 4, at.x, at.y + 13, reach)
    shade.addColorStop(0, '#08091698')
    shade.addColorStop(1, '#08091600')
    ctx.fillStyle = shade
    ctx.fillRect(at.x - reach, at.y + 13 - reach, reach * 2, reach * 2)
    ctx.translate(at.x,at.y+5)
    ctx.scale(1,.52)
    const contact = ctx.createRadialGradient(0,0,14,0,0,67)
    contact.addColorStop(0,'#070610df')
    contact.addColorStop(.42,'#0a081178')
    contact.addColorStop(1,'#0a081100')
    ctx.fillStyle = contact
    ctx.fillRect(-67,-67,134,134)
    for (let i = 0; i < 23; i++) {
      const x = random()*80-40, y = random()*82-41, size = 1+random()*4
      ctx.fillStyle = '#0b0911b0'
      ctx.fillRect(x,y,size,size)
      ctx.fillStyle = random() < .5 ? '#726555' : '#514a47'
      ctx.fillRect(x,y-1.4,size*.8,size*.65)
    }
    ctx.restore()
  }
  for (const wall of walls) {
    if (wall.torch) lightPool(ctx, wall.torch, 130, '#ff8a2b87')
  }
  ctx.restore()
}

// 單格等角牆，兩側石塊在同一高度交錯咬合。只快取少量外觀，避免逐格建立畫布。
export function dungeonWallTexture(scene: Phaser.Scene, wall: Wall) {
  const variant = Math.abs(wall.x*7+wall.y*11)%5
  const { height: wallHeight, pier } = wall
  const plinth = wall.plinth
  const key = ['underwall', variant, wallHeight, wall.edges, !!plinth, !!wall.prop].join('-')
  if (scene.textures.exists(key)) return key
  const surface = scene.textures.createCanvas(key,256,(wallHeight+32)*4)!
  const ctx = surface.getContext()
  const stone = scene.textures.get('terrain/stone-1').getSourceImage() as HTMLImageElement
  const random = noise(variant+482)
  ctx.scale(4,4)
  for (const side of [-1,1]) {
    ctx.save()
    ctx.translate(32,32)
    ctx.transform(side,-.5,0,1,0,0)
    ctx.fillStyle = '#140f10'
    ctx.fillRect(0,0,32,wallHeight)
    for (let row = 0; row < wallHeight / 8; row++) {
      const y = row*8
      for (let x = row%2 ? -8 : 0; x < 32; x+=16) {
        const left = Math.max(0,x), width = Math.min(32,x+16)-left
        ctx.drawImage(stone,stone.width*(.23+random()*.14),stone.height*.33,stone.width*.36,stone.height*.32,left,y,width-.5,7.5)
        ctx.fillStyle = 'rgba(22,23,31,' + ((side>0 ? .52 : .32)+random()*.24) + ')'
        ctx.fillRect(left,y,width-.5,7.5)
        ctx.fillStyle = '#edd8b34a'
        ctx.fillRect(left+.5,y+.2,width-1.5,.7)
        ctx.fillStyle = '#100e1477'
        ctx.fillRect(left,y+6.1,width,1.6)
      }
    }
    if (wallHeight >= 56 && !pier && (wall.edges & (side < 0 ? 1 : 2)) && variant === (side > 0 ? 2 : 3)) {
      ctx.save()
      ctx.scale(1, wallHeight / 56)
      ctx.fillStyle = '#121016'
      ctx.beginPath()
      ctx.arc(16,27,8,Math.PI,Math.PI*2)
      ctx.lineTo(24,45)
      ctx.lineTo(8,45)
      ctx.fill()
      ctx.strokeStyle = '#231d20'
      ctx.lineWidth = 5
      ctx.stroke()
      for (let i = 0; i < 9; i++) {
        ctx.beginPath()
        ctx.arc(16,27,10,Math.PI+i*Math.PI/9, Math.PI+(i+.91)*Math.PI/9)
        ctx.lineWidth = 4
        ctx.strokeStyle = i%2 ? '#776858' : '#938067'
        ctx.stroke()
      }
      for (const x of [11,16,21]) {
        ctx.fillStyle='#50443a'
        ctx.fillRect(x,22,1,22)
        ctx.fillStyle='#231d1a'
        ctx.fillRect(x+1,22,1.5,22)
      }
      ctx.restore()
    }
    const falloff = ctx.createLinearGradient(0,0,0,wallHeight)
    falloff.addColorStop(0,'#070813f2')
    falloff.addColorStop(.42,'#15152531')
    falloff.addColorStop(.8,'#0f0c1433')
    falloff.addColorStop(1,'#06060aea')
    ctx.fillStyle = falloff
    ctx.fillRect(0,0,32,wallHeight)
    ctx.fillStyle = '#887764'
    ctx.fillRect(0,0,32,1.6)
    ctx.fillStyle = '#100e13'
    ctx.fillRect(0,3,32,1.8)
    ctx.restore()
  }
  // 牆頂沉入暗部，連續牆體不顯示逐格拼接的屋頂。
  ctx.beginPath()
  ctx.moveTo(0,15)
  ctx.lineTo(30,0)
  ctx.lineTo(34,0)
  ctx.lineTo(64,15)
  ctx.lineTo(64,16)
  ctx.lineTo(32,32)
  ctx.lineTo(0,16)
  ctx.closePath()
  ctx.fillStyle = plinth ? '#544640' : wallHeight === 24 ? '#292628' : '#0d0d15'
  ctx.fill()
  if (plinth) {
    ctx.save()
    ctx.clip()
    ctx.globalAlpha = .46
    ctx.drawImage(stone, 0, 0, 64, 32)
    ctx.restore()
    ctx.strokeStyle = '#937655'
    ctx.lineWidth = 1.5
    ctx.stroke()
    if (wall.prop) {
      const shadow = ctx.createRadialGradient(32, 16, 0, 32, 16, 26)
      shadow.addColorStop(0, '#120c0ac9')
      shadow.addColorStop(1, '#120c0a00')
      ctx.fillStyle = shadow
      ctx.fill()
    }
    surface.refresh()
    return key
  }
  if (wallHeight === 24) {
    ctx.save()
    ctx.clip()
    ctx.globalAlpha = .18 + variant * .025
    ctx.drawImage(stone, 0, 0, 64, 32)
    ctx.restore()
  }
  // 牆頂只沿走道露出壓頂石，內側沒入陰影。
  ctx.save()
  ctx.clip()
  for (const side of [-1, 1]) {
    if (!(wall.edges & (side < 0 ? 1 : 2))) continue
    ctx.save()
    ctx.translate(32, 32)
    ctx.transform(side, -.5, 0, 1, 0, 0)
    const lip = ctx.createLinearGradient(0, -14, 0, 0)
    lip.addColorStop(0, '#201e2200')
    lip.addColorStop(.68, '#383131')
    lip.addColorStop(.7, '#17141a')
    lip.addColorStop(.77, '#55493e')
    lip.addColorStop(1, '#332c2a')
    ctx.fillStyle = lip
    ctx.fillRect(-14, -14, 60, 14)
    ctx.restore()
  }
  ctx.restore()
  if (pier) {
    // 柱頭、柱身和柱礎沿兩側牆面轉折，正面亮、側面背光。
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.translate(32, 32)
      ctx.transform(side, -.5, 0, 1, 0, 0)
      const course = (y: number, width: number, height: number) => {
        ctx.fillStyle = '#09081288'
        ctx.fillRect(0, y + 2, width + 2, height)
        ctx.fillStyle = side < 0 ? '#776956' : '#403b3a'
        ctx.fillRect(0, y, width, height - .7)
        ctx.fillStyle = side < 0 ? '#c7ac817a' : '#89776370'
        ctx.fillRect(0, y, width, 1)
        ctx.fillStyle = '#13101a70'
        ctx.fillRect(0, y + height - 2, width, 1.5)
      }
      for (let y = 8; y < wallHeight - 8; y += 8) course(y, 8, 8)
      course(-2, 12, 6)
      course(4, 10, 4)
      course(wallHeight - 8, 10, 3)
      course(wallHeight - 5, 12, 5)
      ctx.restore()
    }
    ctx.beginPath()
    ctx.moveTo(20, 24)
    ctx.lineTo(32, 18)
    ctx.lineTo(44, 24)
    ctx.lineTo(32, 30)
    ctx.closePath()
    ctx.fillStyle = '#50473f'
    ctx.fill()
  }
  surface.refresh()
  return key
}
