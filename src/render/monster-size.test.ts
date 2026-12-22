import { expect, test } from 'vitest'
import { huntKinds } from '../data/hunts'
import { monsterScale } from '../data/art'
import { drakeScale, houndScale, instanceScale, monsterSizes } from './monster-size'

test('monsterSizes 涵蓋所有怪物與化身獵物，且最小蟲雀檔放大至 0.50 以上', () => {
  expect([...monsterSizes.keys()].sort()).toEqual(Object.keys(huntKinds).sort())
  for (const [kind, scale] of monsterSizes) {
    if (kind in monsterScale) continue
    expect(scale, kind).toBeGreaterThanOrEqual(0.50)
  }
})

test('體型階梯拉開，同骨架普通怪與化身獵物共用基準比例', () => {
  expect(monsterSizes.get('ash-beetle')!).toBeLessThan(monsterSizes.get('ash-fawn')!)
  expect(monsterSizes.get('ash-fawn')!).toBeLessThan(monsterSizes.get('scorch-goat')!)
  expect(monsterSizes.get('scorch-goat')!).toBeLessThan(monsterSizes.get('ash-wolf')!)
  expect(monsterSizes.get('ash-wolf')!).toBeLessThan(monsterSizes.get('cinder-boar')!)
  expect(monsterSizes.get('slag-golem')!).toBeLessThan(monsterSizes.get('kiln-ogre')!)
  expect(monsterSizes.get('kiln-ogre')!).toBeLessThan(monsterSizes.get('cinder-giant')!)
  expect(monsterSizes.get('rust-skeleton')).toBe(monsterSizes.get('hunt-bone-swordsman'))
  expect(monsterSizes.get('shield-skeleton')).toBe(monsterSizes.get('hunt-bone-guard'))
  expect(monsterSizes.get('bow-skeleton')).toBe(monsterSizes.get('hunt-bone-archer'))
})

test('instanceScale 為一般怪提供確定性 ±7% 個體微差異', () => {
  const base = monsterSizes.get('ash-wolf')!
  const seen = new Set<number>()
  for (let id = 1; id <= 30; id++) {
    const s = instanceScale('ash-wolf', id)
    expect(s).toBe(instanceScale('ash-wolf', id))
    expect(s).toBeGreaterThanOrEqual(base * 0.929)
    expect(s).toBeLessThanOrEqual(base * 1.071)
    seen.add(s)
  }
  expect(seen.size).toBeGreaterThanOrEqual(6)
})

test('首領、吐息綁定與精準輪廓巨怪維持固定基準比例', () => {
  for (const kind of Object.keys(monsterScale)) {
    expect(instanceScale(kind, 1, true)).toBe(0.60)
    expect(instanceScale(kind, 9, true)).toBe(0.60)
  }
  expect(instanceScale('rift-drake', 3)).toBe(drakeScale)
  expect(instanceScale('hellhound', 4)).toBe(houndScale)
  for (const kind of ['web-spinner', 'pit-weaver', 'rock-centipede', 'marsh-hydra', 'fallen-gargoyle']) {
    expect(instanceScale(kind, 1)).toBe(monsterSizes.get(kind))
    expect(instanceScale(kind, 7)).toBe(monsterSizes.get(kind))
  }
})
