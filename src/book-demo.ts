import type { Entry } from './bestiary-data'

/** 圖鑑演示座標為 560×320，背景與控制項由圖鑑負責。繪圖不讀寫當局資料。 */
export interface DemoFrame {
  readonly ctx: CanvasRenderingContext2D
  /** 0 到 1 的演示進度。 */
  readonly t: number
  /** 圖像以中心定位，等比縮放至指定方框。鍵是 public 下的路徑，省略前導斜線和副檔名。 */
  art(key: string, x: number, y: number, size: number,
      options?: { frame?:number; swingMs?:number; angle?: number; flip?: boolean; opacity?: number }): void
  arrow(x:number,y:number,length:number,angle:number,cinder?:boolean,opacity?:number):void
  /** 畫出角色腳下的橢圓陰影。 */
  shadow(x:number, y:number, width:number):void
}

export interface BookDemo {
  readonly assets: readonly string[]
  /** 三個關鍵畫面，分別給動態播放和手動逐步瀏覽。百分比位置遞增。 */
  readonly moments: readonly [number,number,number]
  readonly captions: readonly [string,string,string]
  readonly durationMs: number
  readonly background?: 'town'|'meadow'
  draw(frame:DemoFrame): void
}
export type DemoFactory = (entry: Entry) => BookDemo
