import { mountBestiary } from './bestiary'
import { mountAtlas } from './atlas'
import type { Game } from './core/game'
import { enhanceIcon } from './render/icon-detail'
import { onShortcut } from './render/shortcut'
import './field-guides.css'

export function mountFieldGuides(game: Game): void {
  const place = document.querySelector('#overlay .realm-controls .premise')
  if (!place) return
  const guides = document.createElement('nav')
  guides.className = 'field-guides'
  guides.setAttribute('aria-label', '冒險指南')
  place.append(guides)

  function shortcut(label: string, key: string, icon: string) {
    const button = document.createElement('button')
    button.setAttribute('aria-label', label)
    button.setAttribute('aria-keyshortcuts', key)
    button.setAttribute('aria-haspopup', 'dialog')
    button.innerHTML = `<img alt="" src="/illustrations/ui/${icon}.png">${label}<kbd>${key}</kbd>`
    enhanceIcon(button.querySelector('img')!)
    guides.append(button)
    onShortcut((code, event) => {
      if (code !== 'Key' + key || event.shiftKey || !game.snapshot().character) return
      event.preventDefault()
      button.click()
    })
    return button
  }

  mountAtlas(game, shortcut('世界地圖', 'G', 'location'))
  mountBestiary(shortcut('圖鑑', 'B', 'quest'))
}
