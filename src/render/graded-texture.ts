/** 大型物件的原圖是暖色日光調：降飽和、壓暗成樓層的色調後另存一張，別的地圖照用原圖。乘色降不了飽和，所以不用 setTint。 */
import type Phaser from 'phaser'

export interface Grade {
  /** 紋理鍵的前綴。 */
  readonly name: string
  /** 蓋上中灰的飽和度混色的強度。 */
  readonly saturation: number
  /** 乘色與它的不透明度。 */
  readonly multiply: readonly [color: string, alpha: number]
  /** 原圖裡自己會發光的部分（燈罩、火焰）維持原色：以圖寬、圖高為 1 的橢圓。 */
  readonly lit?: Readonly<Record<string, readonly (readonly [cx: number, cy: number, rx: number, ry: number])[]>>
}

/** 封印地庫的紫色調。 */
export const vaultGrade: Grade = { name: 'vault', saturation: .32, multiply: ['#b4a2d6', .85] }
/** 沉鐘墓廊石磚與洞窟兩區共用：壓到和青灰地板、暖褐岩壁相近。 */
export const cryptGrade: Grade = {
  name: 'crypt', saturation: .6, multiply: ['#8e8c8a', 1],
  lit: {
    'props/lamp': [[.4, .29, .1, .1], [.595, .443, .1, .1], [.4, .578, .1, .1]],
    'props/watch-fire': [[.497, .25, .21, .235]],
  },
}
/** 深井礦軌石磚與冷藍晶脈洞窟共用：冷藍灰調，保留燈罩與火焰原色。 */
export const shaftGrade: Grade = {
  name: 'shaft', saturation: .55, multiply: ['#7c96b0', .95],
  lit: {
    'props/lamp': [[.4, .29, .1, .1], [.595, .443, .1, .1], [.4, .578, .1, .1]],
    'props/watch-fire': [[.497, .25, .21, .235]],
  },
}
/** 熔核監工層玄武岩石磚與青銅爐線：壓低飽和度成暖炭銅色，保留火焰原色。 */
export const coreGrade: Grade = {
  name: 'core', saturation: .45, multiply: ['#b88a76', .88],
  lit: {
    'props/watch-fire': [[.497, .25, .21, .235]],
  },
}
/** 熄燈聖殿 1F 外殿：暮紫灰金＋冷燭。 */
export const templeGrade: Grade = {
  name: 'temple', saturation: .52, multiply: ['#aba0b8', .90],
  lit: {
    'props/lamp': [[.4, .29, .1, .1], [.595, .443, .1, .1], [.4, .578, .1, .1]],
    'props/watch-fire': [[.497, .25, .21, .235]],
  },
}
/** 熄燈聖殿 2F 暗燭迴廊：暗青灰石板＋幽藍燭光。 */
export const sanctumGrade: Grade = {
  name: 'sanctum', saturation: .58, multiply: ['#7c8ca8', .92],
  lit: {
    'props/lamp': [[.4, .29, .1, .1], [.595, .443, .1, .1], [.4, .578, .1, .1]],
    'props/watch-fire': [[.497, .25, .21, .235]],
  },
}
/** 熄燈聖殿 3F 殘燼聖壇：黑曜金箔＋暗紅餘燼。 */
export const altarGrade: Grade = {
  name: 'altar', saturation: .55, multiply: ['#9e7678', .90],
  lit: {
    'props/watch-fire': [[.497, .25, .21, .235]],
  },
}
/** 逆潮水道 2F 深閘閥室：深海青石磚＋濕潤青銅鑲線＋暗橘閥爐微光。 */
export const cisternGrade: Grade = {
  name: 'cistern', saturation: .56, multiply: ['#7294a6', .92],
  lit: {
    'props/lamp': [[.4, .29, .1, .1], [.595, .443, .1, .1], [.4, .578, .1, .1]],
    'props/watch-fire': [[.497, .25, .21, .235]],
  },
}

const towerLit = {
  'props/lamp': [[.4, .29, .1, .1], [.595, .443, .1, .1], [.4, .578, .1, .1]],
  'props/watch-fire': [[.497, .25, .21, .235]],
} as const
/** 回燈塔 2F 折射鏡廊：海霧銀青石磚＋鏡面冷青光。 */
export const tower2fGrade: Grade = { name: 'tower-2f', saturation: .56, multiply: ['#8aa8b6', .90], lit: towerLit }
/** 回燈塔 3F 雙環風廊：風蝕灰岩＋海風青銀。 */
export const tower3fGrade: Grade = { name: 'tower-3f', saturation: .62, multiply: ['#9caaa4', .88], lit: towerLit }
/** 回燈塔 4F 逆光石階：暮影灰金石磚＋斜陽逆光琥珀。 */
export const tower4fGrade: Grade = { name: 'tower-4f', saturation: .50, multiply: ['#a89a84', .90], lit: towerLit }
/** 回燈塔 5F 侍衛窄橋：暗鐵鋼灰石磚＋冷銅衛燈。 */
export const tower5fGrade: Grade = { name: 'tower-5f', saturation: .64, multiply: ['#80868e', .92], lit: towerLit }
/** 回燈塔 6F 無焰鏡廳：深星藍銀黑石＋冷月無焰光束。 */
export const tower6fGrade: Grade = { name: 'tower-6f', saturation: .54, multiply: ['#727ea4', .92], lit: towerLit }

export function floorGrade(id: string): Grade {
  if (id === 'shaft') return shaftGrade
  if (id === 'core') return coreGrade
  if (id === 'vault') return vaultGrade
  if (id === 'temple') return templeGrade
  if (id === 'sanctum') return sanctumGrade
  if (id === 'altar') return altarGrade
  if (id === 'cistern') return cisternGrade
  if (id === 'tower-2f') return tower2fGrade
  if (id === 'tower-3f') return tower3fGrade
  if (id === 'tower-4f') return tower4fGrade
  if (id === 'tower-5f') return tower5fGrade
  if (id === 'tower-6f') return tower6fGrade
  return cryptGrade
}

export function gradedTexture(scene: Phaser.Scene, path: string, { name, saturation, multiply: [color, alpha], lit }: Grade) {
  const key = name + '-' + path
  if (scene.textures.exists(key)) return key
  const source = scene.textures.get(path).getSourceImage() as HTMLImageElement
  const texture = scene.textures.createCanvas(key, source.width, source.height)!
  const ctx = texture.getContext()
  ctx.drawImage(source, 0, 0)
  for (const [mode, fill, opacity] of [['saturation', '#808080', saturation], ['multiply', color, alpha]] as const) {
    ctx.globalCompositeOperation = mode
    ctx.globalAlpha = opacity
    ctx.fillStyle = fill
    ctx.fillRect(0, 0, source.width, source.height)
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(source, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  const spots = lit?.[path]
  if (spots) {
    ctx.save()
    ctx.beginPath()
    for (const [cx, cy, rx, ry] of spots) {
      ctx.moveTo((cx + rx) * source.width, cy * source.height)
      ctx.ellipse(cx * source.width, cy * source.height, rx * source.width, ry * source.height, 0, 0, Math.PI * 2)
    }
    ctx.clip()
    ctx.clearRect(0, 0, source.width, source.height)
    ctx.drawImage(source, 0, 0)
    ctx.restore()
  }
  texture.refresh()
  return key
}
