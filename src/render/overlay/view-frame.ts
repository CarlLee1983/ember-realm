import { VIEW } from '../iso'
import { panelLayout } from '../theme'

/**
 * 把畫布在瀏覽器視窗中的位置寫成 CSS 變數（--view-left、--view-right、--view-top、--view-height、--view-scale），
 * 覆蓋層的槽位視窗與同伴列才會貼著畫布而不是瀏覽器視窗的邊；--view-height 是底部面板以上的高度，視窗高度上限依它算，面板永遠看得到；
 * --view-scale 是畫布相對內部解析度的放大倍數，狀態圖示列據此跟著縮放。
 */
export function trackViewFrame(root: HTMLElement): void {
  const apply = (name: string, value: string) => {
    if (root.style.getPropertyValue(name) !== value) root.style.setProperty(name, value)
  }
  const frame = () => {
    const canvas = document.querySelector('#game canvas')
    if (canvas) {
      const rect = canvas.getBoundingClientRect()
      apply('--view-left', `${rect.left}px`)
      apply('--view-right', `${document.documentElement.clientWidth - rect.right}px`)
      apply('--view-top', `${rect.top}px`)
      apply('--view-height', `${(panelLayout.top * rect.width) / VIEW.width}px`)
      apply('--view-scale', String(rect.width / VIEW.width))
    }
    requestAnimationFrame(frame)
  }
  frame()
}
