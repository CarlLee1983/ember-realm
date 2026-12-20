import type Phaser from 'phaser'
import { expect, test } from 'vitest'
import { flightSpellTexture } from './flight-spell'

// 已暖機的場景不應重新建立畫布。
const warmScene = { textures: { exists: () => true } } as unknown as Phaser.Scene

test('各法術的飛行各有六幀，未知法術共用一套紋理', () => {
  const keys = new Set<string>()
  for (const id of ['firebolt', 'fireball', 'firestorm', 'frostbind', 'lull', 'hush', 'thunder', 'venom', 'rift-breath', 'hellfire', 'other']) {
    for (let frame = 0; frame < 6; frame++) {
      const key = flightSpellTexture(warmScene, id, frame)
      keys.add(key)
      if (id === 'other') expect(flightSpellTexture(warmScene, 'unknown', frame)).toBe(key)
    }
  }
  expect(keys.size).toBe(66)
})
