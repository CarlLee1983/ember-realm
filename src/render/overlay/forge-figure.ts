import type { CharacterSnapshot } from '../../core/character'
import type { InventorySnapshot } from '../../core/inventory'
import { artUrl, basePlayerTexture } from '../art'
import { el } from './dom'

export function showCharacterArt(image: HTMLImageElement, texture: string) {
  const fallback = artUrl(texture)
  image.onerror = () => {
    image.onerror = null
    image.src = fallback
  }
  image.src = fallback.replace('/illustrations/', '/detail/')
}

export function gearFigure(character: CharacterSnapshot, inventory: InventorySnapshot) {
  const image = el('img', { alt: character.className + '職業立繪' })
  showCharacterArt(image, basePlayerTexture({ character, inventory }, false))
  return image
}
