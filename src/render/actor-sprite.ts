import Phaser from 'phaser'
import type { Point } from '../core/map'
import { artSizes } from '../data/art'

/** 角色與怪物的三種姿勢：待機（輕微起伏）、移動（上下彈跳）、攻擊（朝目標前撲）。只動位移、不縮放（首領的固定整數倍放大除外），像素才不會糊。 */
export type Pose = 'idle' | 'move' | 'attack'

const timing = {
  /** 位置一變就算移動中；之後撐這麼久才回待機，免得核心一步一步走時姿勢閃爍。 */
  moveHoldMs: 140,
  attackMs: 280,
  idlePeriodMs: 1600,
  hopPeriodMs: 340,
}
const motion = { idleLift: 1, hop: 3, lunge: 9, attackLift: 2 }
const shadow = { width: 22, height: 10, alpha: 0.35 }

/**
 * 一個會動的角色畫面：腳下的影子加一張 32×32 的圖。腳底站在容器原點，
 * 姿勢只動圖的位移與縮放，不碰核心；面向依最近一次水平移動，圖預設朝左。
 */
export class ActorSprite {
  readonly container: Phaser.GameObjects.Container
  private readonly image: Phaser.GameObjects.Image
  private last: Point | null = null
  private movingUntil = 0
  private attack: { readonly start: number; readonly dx: number; readonly dy: number } | null = null

  /** scale 是圖的整數倍放大（首領用），影子與底圈不放大。 */
  constructor(scene: Phaser.Scene, texture: string, underlay: readonly Phaser.GameObjects.GameObject[] = [], scale = 1) {
    const { width, height, feetY } = artSizes.sprite
    const base = scene.add.ellipse(0, 0, shadow.width, shadow.height, 0x000000, shadow.alpha)
    this.image = scene.add.image(0, 0, texture).setOrigin(0.5, feetY / height).setScale(scale)
    this.container = scene.add.container(0, 0, [base, ...underlay, this.image])
    this.container.setSize(width, height)
  }

  /** 每幀呼叫：at 是腳底的世界像素座標。 */
  update(now: number, at: Point, depth: number) {
    const { last } = this
    if (last && (last.x !== at.x || last.y !== at.y)) {
      this.movingUntil = now + timing.moveHoldMs
      if (at.x !== last.x) this.image.setFlipX(at.x > last.x)
    }
    this.last = at
    this.container.setPosition(at.x, at.y).setDepth(depth)
    this.applyPose(now)
  }

  /** 目前畫的圖（紋理鍵）。 */
  get texture(): string {
    return this.image.texture.key
  }

  /** 換圖（玩家變身成形態的外觀）；同一張就什麼都不做。 */
  setTexture(texture: string) {
    if (this.image.texture.key !== texture) this.image.setTexture(texture)
  }

  /** 身上有狀態時整張圖染上那個顏色（怪物的簡單視覺提示）；null 還原。 */
  tint(color: number | null) {
    if (color === null) this.image.clearTint()
    else this.image.setTint(color)
  }

  /** 朝世界像素座標 toward 出手；出手期間面向目標。 */
  attackToward(now: number, toward: Point) {
    const from = this.last
    if (!from) return
    const length = Math.hypot(toward.x - from.x, toward.y - from.y) || 1
    this.attack = { start: now, dx: (toward.x - from.x) / length, dy: (toward.y - from.y) / length }
    if (toward.x !== from.x) this.image.setFlipX(toward.x > from.x)
  }

  pose(now: number): Pose {
    if (this.attack && now - this.attack.start < timing.attackMs) return 'attack'
    return now < this.movingUntil ? 'move' : 'idle'
  }

  destroy() {
    this.container.destroy()
  }

  private applyPose(now: number) {
    const { image } = this
    switch (this.pose(now)) {
      case 'attack': {
        const attack = this.attack
        if (!attack) return
        const swing = Math.sin((Math.PI * (now - attack.start)) / timing.attackMs)
        image.setPosition(Math.round(attack.dx * motion.lunge * swing), Math.round(attack.dy * motion.lunge * swing * 0.5 - motion.attackLift * swing))
        return
      }
      case 'move':
        image.setPosition(0, -Math.round(Math.abs(Math.sin((Math.PI * now) / timing.hopPeriodMs)) * motion.hop))
        return
      case 'idle':
        image.setPosition(0, Math.sin((2 * Math.PI * now) / timing.idlePeriodMs) > 0.3 ? -motion.idleLift : 0)
    }
  }
}
