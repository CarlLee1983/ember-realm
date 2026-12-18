import Phaser from 'phaser'
import type { Game } from '../core/game'
import { viewSize } from './view-density'
import { WorldScene } from './scene'
import { palette } from './theme'

function size() {
  return viewSize(window.innerWidth, window.innerHeight, window.devicePixelRatio, true)
}

function fit(game: Phaser.Game, scene: WorldScene) {
  const { width, height, cssWidth, cssHeight } = size()
  const { canvas, scale } = game
  canvas.style.width = `${cssWidth}px`
  canvas.style.height = `${cssHeight}px`
  // resize 也會 refresh，據 CSS 邊界重算置中與滑鼠座標。
  if (width !== canvas.width || height !== canvas.height) {
    scene.beforeCanvasResize()
    scale.resize(width, height)
  } else scale.refresh()
}

/** onReady：美術載完、場景建好後呼叫一次。 */
export function launch(sim: Game, onReady: () => void, onLoading: (percent: number | null) => void): WorldScene {
  const scene = new WorldScene(sim, onReady, onLoading)
  const { width, height } = size()
  const game = new Phaser.Game({
    type: Phaser.CANVAS,
    autoFocus: false,
    loader: { maxParallelDownloads: 12 },
    backgroundColor: palette.background,
    pixelArt: false,
    antialias: true,
    roundPixels: false,
    scale: {
      parent: 'game',
      mode: Phaser.Scale.NONE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width,
      height,
    },
    callbacks: { postBoot: game => fit(game, scene) },
    scene,
  })
  // 跨螢幕時，內嵌頁面可能只改 DPR，沒有 resize 或媒體查詢事件。
  let dpr = window.devicePixelRatio
  let settled = false
  const resize = () => {
    settled = false
    dpr = window.devicePixelRatio
    fit(game, scene)
  }
  game.events.on(Phaser.Core.Events.PRE_STEP, () => {
    if (window.devicePixelRatio !== dpr) resize()
  })
  // 單一 Canvas 場景。第一次穩定閱讀仍完整畫一幀，其後只略過清屏與繪製，
  // 保留 Phaser 更新、時間採樣、輸入和銷毀，並在同幀還原繪圖設定。
  game.events.on(Phaser.Core.Events.POST_STEP, () => {
    const ready = scene.readingFrame && scene.sys.isActive() && scene.sys.isVisible()
    const retain = settled && ready
    settled = ready
    if (!retain) return
    const { config } = game.renderer
    if (!('clearBeforeRender' in config) || config.clearBeforeRender !== true) return
    config.clearBeforeRender = false
    scene.sys.setVisible(false)
    game.events.once(Phaser.Core.Events.POST_RENDER, () => {
      scene.sys.setVisible(true)
      config.clearBeforeRender = true
    })
  })
  window.addEventListener('resize', resize)
  game.events.once(Phaser.Core.Events.DESTROY, () => window.removeEventListener('resize', resize))
  return scene
}
