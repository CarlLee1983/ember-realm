import { expect, it } from 'vitest'
import { previewMotion } from './book-motion'

it('地城一般怪依自己的射程預覽攻擊，骷髏借用對應形態的圖集', () => {
  expect(previewMotion('monster', 'rust-skeleton')).toMatchObject({ atlas: 'frames/forms/bone-swordsman', flight: undefined })
  expect(previewMotion('monster', 'shield-skeleton')).toMatchObject({ atlas: 'frames/forms/bone-guard', flight: undefined })
  expect(previewMotion('monster', 'bow-skeleton')).toMatchObject({ atlas: 'frames/forms/bone-archer', flight: 'arrow' })
  expect(previewMotion('monster', 'kiln-ogre')).toMatchObject({ atlas: 'frames/monsters/kiln-ogre', flight: undefined })
})
