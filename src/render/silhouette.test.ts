import { afterEach, expect, test, vi } from 'vitest'
import { frontOf, silhouetteColors, Silhouettes, type Figure } from './silhouette'

const wall = (depth: number, left: number, top: number) => ({ depth, left, top, width: 40, height: 80 })
const actor = { depth: 10, left: 100, top: 100, width: 40, height: 60 }

test('只有畫在角色之前、又疊到角色身上的牆會遮住他', () => {
  const front = wall(11, 120, 110)
  expect(frontOf(actor, [front, wall(9, 120, 110), wall(11, 200, 110), wall(11, 120, 200)])).toEqual([front])
})

test('怪物的輪廓和自己人分得出來', () => {
  expect(silhouetteColors.foe).not.toBe(silhouetteColors.friend)
})

afterEach(() => vi.unstubAllGlobals())

/** 假的場景：記下每張輪廓畫布塗過的顏色。 */
function stage() {
  const fills: string[] = []
  const context = () => new Proxy({ canvas: { width: 64, height: 96 } } as Record<string | symbol, unknown>, {
    get: (target, key) => key in target ? target[key] : () => {},
    set: (target, key, value) => (key === 'fillStyle' && fills.push(value), target[key] = value, true),
  })
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: context }) })
  const scene = {
    textures: { createCanvas: (key: string) => ({ key, width: 1, height: 1, setSize: () => {}, getContext: context, refresh: () => {} }), remove: () => {} },
    add: {
      image: () => {
        const image = { visible: true, setOrigin: () => image, setScale: () => image, setDepth: () => image, setPosition: () => image,
          setTexture: () => image, setVisible: (visible: boolean) => (image.visible = visible, image), destroy: () => {} }
        return image
      },
    },
  }
  return { fills, silhouettes: new Silhouettes(scene as never) }
}

const frame = { name: '0', cutWidth: 40, cutHeight: 60, cutX: 0, cutY: 0, source: { image: {} } }
const picture = (x: number, y: number, depth: number) => ({ x, y, depth, visible: true, flipX: false, scaleX: 1, scaleY: 1,
  displayOriginX: 20, displayOriginY: 60, frame, texture: { key: 'art' }, scene: {} })
const figure = (patch: Partial<{ visible: boolean; alpha: number }> = {}) => ({
  container: { x: 100, y: 100, depth: 10, visible: true, alpha: 1, ...patch }, image: picture(0, 0, 0), revision: 0,
}) as unknown as Figure
const front = picture(100, 100, 11) as never

test('被牆擋住的角色照陣營上色，走出來就收起', () => {
  const { fills, silhouettes } = stage()
  const hero = figure(), foe = figure()

  silhouettes.update([{ figure: hero, side: 'friend' }, { figure: foe, side: 'foe' }], [front])
  expect(silhouettes.shown).toBe(2)
  expect(fills).toEqual([silhouetteColors.friend, silhouetteColors.foe])

  silhouettes.update([{ figure: hero, side: 'friend' }, { figure: foe, side: 'foe' }], [])
  expect(silhouettes.shown).toBe(0)
})

test('掉落物被擋住另外上色、另外計數', () => {
  const { fills, silhouettes } = stage()

  silhouettes.update([{ figure: figure(), side: 'loot' }, { figure: figure(), side: 'foe' }], [front])

  expect(fills[0]).toBe(silhouetteColors.loot)
  expect(silhouettes.count('loot')).toBe(1)
  expect(silhouettes.shown).toBe(2)
  silhouettes.update([], [front])
  expect(silhouettes.count('loot')).toBe(0)
})

test.each([['藏起來', { visible: false }], ['淡掉（隱身或倒下）', { alpha: .5 }]] as const)('%s的角色擋在牆後不畫輪廓', (_, patch) => {
  const { silhouettes } = stage()

  silhouettes.update([{ figure: figure(patch), side: 'foe' }], [front])

  expect(silhouettes.shown).toBe(0)
})
