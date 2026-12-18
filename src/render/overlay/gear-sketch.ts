import { enhanceIcon } from '../icon-detail'
import { el } from './dom'

export function emptySlot(slot: string, index = 0) {
  const id = slot === 'ring' && index === 1 ? 'ring-two' : slot
  return enhanceIcon(el('img', { src: '/illustrations/slots/' + id + '.png', alt: '' }))
}
