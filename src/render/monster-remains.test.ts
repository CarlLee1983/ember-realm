import type Phaser from 'phaser'
import { expect, test } from 'vitest'
import type { MonsterSnapshot } from '../core/monsters'
import { createMonsterRemains } from './monster-remains'

test('殘骸落在原格地表與影子之間，依材質換圖、依體型縮放', () => {
  const scene = {
    textures: { exists: () => true },
    add: {
      image(x: number, y: number, key: string) {
        return {
          x, y, texture: { key }, depth: 0, scale: 0,
          setDepth(z: number) { this.depth = z; return this },
          setScale(scale: number) { this.scale = scale; return this },
          setFlipX() { return this },
        }
      },
    },
  } as unknown as Phaser.Scene
  const fallen = (kind: string, halfWidth: number) => createMonsterRemains(scene,
    { kind, id: 1, x: 4, y: 2 } as MonsterSnapshot, { height: 30, halfWidth })
  const beetle = fallen('ash-beetle', 13)
  expect(beetle).toMatchObject({ x: 64, y: 96 })
  expect(beetle.depth).toBeGreaterThan(-1)
  expect(beetle.depth).toBeLessThan(-.75)
  expect(fallen('pit-weaver', 45).scale).toBeGreaterThan(beetle.scale)
  const keys = ['ash-beetle', 'ash-wolf', 'rift-drake', 'slag-golem', 'tile-slime'].map(kind =>
    fallen(kind, 24).texture.key)
  expect(new Set(keys).size).toBe(5)
})
