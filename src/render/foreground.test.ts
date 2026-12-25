import { expect, test } from 'vitest'
import { project } from './iso'
import { updateForeground } from './foreground'

const wallAt = (x: number, y: number) => {
  const foot = project({ x, y })
  return {
    x: foot.x, y: foot.y, depth: x + y, alpha: 1, visible: true,
    displayWidth: 64, displayHeight: 96, originX: .5, originY: 1 - 16 / 96,
    setAlpha(value: number) { this.alpha = value; return this },
    setVisible(value: boolean) { this.visible = value; return this },
  }
}

// 牆在 (20, 20)，腳點是世界像素 (0, 640)；鏡頭看得到的範圍是 960×540。
const onWall = { x: -480, y: 400 }
const farAway = { x: -480, y: 2000 }

test('鏡頭外的牆不畫也不算遮擋，移進鏡頭的同一幀就恢復並淡出', () => {
  const wall = wallAt(20, 20)
  const behind = [project({ x: 19, y: 19 })]
  updateForeground([{ image: wall }], behind, farAway)
  expect(wall.visible).toBe(false)
  expect(wall.alpha).toBe(1)
  updateForeground([{ image: wall }], behind, onWall)
  expect(wall.visible).toBe(true)
  expect(wall.alpha).toBe(.25)
})

test('剪影樓層的牆在角色前面也保持不透明，掛在牆上的陳設一樣', () => {
  const wall = wallAt(20, 20), torch = wallAt(20, 20)
  updateForeground([{ image: wall, solid: true }, { image: torch, parent: wall, solid: true }], [project({ x: 19, y: 19 })], onWall)
  expect([wall.alpha, torch.alpha]).toEqual([1, 1])
})

test('淡出時離開鏡頭的牆，角色走開後再移進鏡頭是實心的', () => {
  const wall = wallAt(20, 20)
  updateForeground([{ image: wall }], [project({ x: 19, y: 19 })], onWall)
  updateForeground([{ image: wall }], [], farAway)
  updateForeground([{ image: wall }], [], onWall)
  expect(wall.visible).toBe(true)
  expect(wall.alpha).toBe(1)
})

test('只露出一角的牆仍然畫出來', () => {
  const wall = wallAt(20, 20)
  // 牆的輪廓是 x -32 到 32、y 560 到 656。
  for (const scroll of [{ x: 31, y: 400 }, { x: -991, y: 400 }, { x: -480, y: 655 }, { x: -480, y: 21 }]) {
    updateForeground([{ image: wall }], [], scroll)
    expect(wall.visible).toBe(true)
  }
})

test('牆頂的陳設跟著牆淡出，牆本身在鏡頭外時也一樣', () => {
  const wall = wallAt(20, 20)
  const torch = { ...wallAt(20, 20), y: 400, displayHeight: 40, originY: .84 }
  // 鏡頭下緣停在 y 440：看得到牆頂的陳設，看不到牆。
  const scroll = { x: -480, y: -100 }
  updateForeground([{ image: wall }, { image: torch, parent: wall }], [project({ x: 19, y: 19 })], scroll)
  expect(wall.visible).toBe(false)
  expect(torch.visible).toBe(true)
  expect(torch.alpha).toBe(.25)
})

test('同一群組的任一片擋到人，整組一起淡出，別的群組不受影響', () => {
  const gate = {}, other = {}
  const post = wallAt(20, 20), arch = wallAt(24, 16), far = wallAt(24, 16)
  const pieces = [{ image: post, group: gate }, { image: arch, group: gate }, { image: far, group: other }]
  updateForeground(pieces, [project({ x: 19, y: 19 })], onWall)
  expect([post.alpha, arch.alpha, far.alpha]).toEqual([.25, .25, 1])
  updateForeground(pieces, [], onWall)
  expect([post.alpha, arch.alpha]).toEqual([1, 1])
})

test('擋到人的那一片在鏡頭外，同組看得到的片仍然淡出', () => {
  const gate = {}
  const wall = wallAt(20, 20), top = { ...wallAt(20, 20), y: 400, displayHeight: 40, originY: .84 }
  updateForeground([{ image: wall, group: gate }, { image: top, group: gate }], [project({ x: 19, y: 19 })], { x: -480, y: -100 })
  expect(wall.visible).toBe(false)
  expect(top.alpha).toBe(.25)
})
