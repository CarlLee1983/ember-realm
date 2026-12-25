import { expect, test } from 'vitest'
import { caveFloor } from '../data/caves'
import { standOnCave } from './cave-layer'

/** 只記下圖片用了哪張紋理、有沒有染色；紋理一律當作已經做好。 */
function placed(id: 'crypt' | 'shaft' | 'foundry' | 'mine') {
  const images: { key: string; tint?: number }[] = []
  const scene = {
    textures: { exists: () => true },
    add: {
      image: (_x: number, _y: number, key: string) => {
        const record: (typeof images)[number] = { key }
        images.push(record)
        const image = { setDisplaySize: () => image, setOrigin: () => image, setDepth: () => image, setTint: (tint: number) => { record.tint = tint; return image } }
        return image
      },
    },
  }
  standOnCave(scene as never, id, 'props/bell', { x: 10, y: 10 }, 3)
  return images.find(each => each.key.endsWith('props/bell'))
}

test('混用樓層的大型物件用降飽和的副本、不再染色；整層洞窟照舊用原圖染色', () => {
  expect(placed('crypt')).toEqual({ key: 'crypt-props/bell' })
  expect(placed('shaft')).toEqual({ key: 'shaft-props/bell' })
  expect(placed('foundry')).toEqual({ key: 'props/bell', tint: caveFloor('foundry').tint })
  expect(placed('mine')).toEqual({ key: 'props/bell', tint: caveFloor('mine').tint })
})
