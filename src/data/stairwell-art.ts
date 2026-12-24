// 由 tools/bake-stairwells.mjs 產生，不要手改。
import type { StairwellPiece } from './stairwell-piece'

/** 圖檔像素對世界像素的倍率。 */
export const stairwellArtScale = 2

export const stairwellArt: Readonly<Record<'down' | 'up', { readonly width: number; readonly height: number; readonly pieces: readonly StairwellPiece[] }>> = {
  down: {
    width: 512, height: 310,
    pieces: [
      { layer: 'floor', dx: 0, dy: 0, u: 0, v: 0, w: 302, h: 162, x: -91, y: -19.5 },
      { layer: 'cell', dx: 0, dy: -1, u: 304, v: 0, w: 78, h: 158, x: -7, y: -55 },
      { layer: 'cell', dx: 1, dy: -1, u: 0, v: 164, w: 130, h: 146, x: 31, y: -54.5 },
    ],
  },
  up: {
    width: 512, height: 146,
    pieces: [
      { layer: 'cell', dx: 1, dy: -1, u: 0, v: 0, w: 130, h: 146, x: 31, y: -54.5 },
      { layer: 'cell', dx: 1, dy: 0, u: 132, v: 0, w: 120, h: 90, x: -1, y: -16 },
      { layer: 'cell', dx: 0, dy: -1, u: 254, v: 0, w: 78, h: 86, x: -7, y: -59 },
      { layer: 'cell', dx: 0, dy: 0, u: 334, v: 0, w: 114, h: 86, x: -25.5, y: -27.5 },
    ],
  },
}
