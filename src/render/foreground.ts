import type Phaser from 'phaser'
import type { Point, Tile } from '../core/map'
import { VIEW } from './iso'
import { obscuresActor } from './map-decor'

type ForegroundImage = Pick<Phaser.GameObjects.Image,
  'x' | 'y' | 'depth' | 'alpha' | 'visible' | 'displayWidth' | 'displayHeight' | 'originX' | 'originY'> & {
    setAlpha(value: number): unknown
    setVisible(value: boolean): unknown
  }

export interface ForegroundPiece<T extends ForegroundImage = ForegroundImage> {
  readonly image: T
  /** 建築所在的格子，給點擊判定算遮擋。 */
  readonly tiles: readonly Tile[]
  /** 掛在牆上的陳設跟著這面牆淡出。 */
  readonly parent?: T
  /** 剪影樓層的牆維持不透明：不淡出也不擋點擊，被遮住的角色由 `silhouette.ts` 畫輪廓。 */
  readonly solid?: boolean
}

/** 鏡頭外仍持續更新的寬度。圖上的燈火最遠在畫面外 30 像素還會發光，亮不亮要看當下的透明度。 */
const margin = 64

function inView({ x, y, originX, originY, displayWidth, displayHeight }: ForegroundImage, scroll: Point) {
  const left = x - originX * displayWidth, top = y - originY * displayHeight
  return left < scroll.x + VIEW.width + margin && left + displayWidth > scroll.x - margin &&
    top < scroll.y + VIEW.height + margin && top + displayHeight > scroll.y - margin
}

/** 鏡頭外的牆與陳設不畫，也不比對角色。移進鏡頭的那一幀先算好透明度才繪製。 */
export function updateForeground(pieces: Iterable<Pick<ForegroundPiece, 'image' | 'parent' | 'solid'>>, feet: readonly Point[], scroll: Point) {
  for (const { image, parent = image, solid } of pieces) {
    const shown = inView(image, scroll)
    if (image.visible !== shown) image.setVisible(shown)
    if (!shown) continue
    const alpha = !solid && feet.some(point => obscuresActor(parent, point)) ? .25 : 1
    if (image.alpha !== alpha) image.setAlpha(alpha)
  }
}
