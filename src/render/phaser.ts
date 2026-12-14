import Phaser from 'phaser'
import type { Game } from '../core/game'
import { VIEW } from './iso'
import { WorldScene } from './scene'
import { palette } from './theme'

/** 放得下就取最大整數倍；視窗比 960×540 小時改成整張縮小，面板才不會被裁掉。 */
function zoomFor(width: number, height: number): number {
  const fit = Math.min(width / VIEW.width, height / VIEW.height)
  return fit >= 1 ? Math.floor(fit) : fit
}

/** onReady：美術載完、場景建好後呼叫一次。 */
export function launch(sim: Game, onReady: () => void): WorldScene {
  const scene = new WorldScene(sim, onReady)
  const fit = (game: Phaser.Game) => game.scale.setZoom(zoomFor(window.innerWidth, window.innerHeight))
  const game = new Phaser.Game({
    type: Phaser.CANVAS,
    backgroundColor: palette.background,
    pixelArt: true,
    roundPixels: true,
    scale: {
      parent: 'game',
      mode: Phaser.Scale.NONE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: VIEW.width,
      height: VIEW.height,
    },
    callbacks: { postBoot: fit },
    scene,
  })
  window.addEventListener('resize', () => fit(game))
  return scene
}
