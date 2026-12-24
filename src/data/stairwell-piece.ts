/** 樓口圖集的一片：在圖內的範圍（u、v、w、h）與相對樓口左上格格心的位置（x、y）。floor 層貼地；cell 層跟著 (dx, dy) 那一格的深度。 */
export interface StairwellPiece {
  readonly layer: 'floor' | 'cell'
  readonly dx: number
  readonly dy: number
  readonly u: number
  readonly v: number
  readonly w: number
  readonly h: number
  readonly x: number
  readonly y: number
}
