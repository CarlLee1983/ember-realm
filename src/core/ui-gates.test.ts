import { describe, expect, it } from 'vitest'
import type { Skills } from '../data/skills'
import { parseMap } from './map'
import { cast } from './test-companions'
import { createFormGame, transform } from './test-forms'
import { testSkills, wearing } from './test-support'

const field = () => parseMap(['.'.repeat(10)], { x: 0, y: 0 })
const armed = { worn: wearing({ weapon: 'sword', body: 'vest' }) }
const bowed = { worn: wearing({ weapon: 'bow', body: 'vest' }, { itemId: 'arrow', quantity: 50 }) }

/** 畫面灰顯快捷欄與技能視窗用的現況：形態封鎖與武器限制由核心算在快照裡，畫面不重算規則。 */
const hotbarOf = (game: ReturnType<typeof createFormGame>) => game.snapshot().hotbar.map(slot => (slot?.kind === 'skill' ? [slot.skill.id, slot.effectiveSkillId, slot.formBlocked] : slot))

describe('快捷欄技能格的形態封鎖', () => {
  const setUp = () => {
    const game = createFormGame(field(), {}, armed)
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'smash' } })
    game.dispatch({ type: 'set-hotbar', slot: 1, entry: { kind: 'skill', skillId: 'awaken' } })
    game.dispatch({ type: 'set-hotbar', slot: 9, entry: { kind: 'skill', skillId: 'rally' } })
    game.dispatch({ type: 'set-hotbar', slot: 2, entry: { kind: 'item', itemId: 'tonic' } })
    return game
  }

  it('沒有形態時沒有格子被封鎖', () => {
    expect(hotbarOf(setUp()).slice(0, 3)).toEqual([['smash', 'smash', false], ['awaken', 'awaken', false], expect.objectContaining({ kind: 'item' })])
  })

  it('道具形態（封鎖）：職業技能格全部封鎖（兩頁都算），進入形態的技能與道具不封鎖；解除就還原', () => {
    const game = setUp()
    transform(game, 'scrollOne', 'beast')

    expect(hotbarOf(game).filter(slot => slot !== null).map(slot => (Array.isArray(slot) ? slot : 'item'))).toEqual([['smash', 'smash', true], ['awaken', 'awaken', false], 'item', ['rally', 'rally', true]])

    game.dispatch({ type: 'end-form' })
    expect(hotbarOf(game).filter(Array.isArray).map(slot => slot[2])).toEqual([false, false, false])
  })

  it('覺醒形態（保留）：沒有格子被封鎖', () => {
    const game = setUp()
    cast(game, 'awaken', 1)

    expect(hotbarOf(game).filter(Array.isArray).map(slot => slot[2])).toEqual([false, false, false])
  })

  it('替換形態：第 0 格改放護身（不封鎖），沒列的格子封鎖；存檔的快捷欄不動', () => {
    const game = setUp()
    game.dispatch({ type: 'set-hotbar', slot: 3, entry: { kind: 'skill', skillId: 'mask' } })
    game.dispatch({ type: 'use-hotbar', slot: 3 })

    expect(hotbarOf(game).filter(Array.isArray)).toEqual([['smash', 'guard', false], ['awaken', 'awaken', false], ['mask', 'mask', false], ['rally', 'rally', true]])
    expect(game.save(new Date(0))?.hotbar.slice(0, 2)).toEqual([{ kind: 'skill', skillId: 'smash' }, { kind: 'skill', skillId: 'awaken' }])
  })
})

describe('技能視窗的灰顯現況（classSkills）', () => {
  const skills: Skills = { smash: { ...testSkills.smash!, requiresWeapon: ['bow'] } }
  const rows = (game: ReturnType<typeof createFormGame>) => game.snapshot().classSkills.map(({ id, requiresWeapon, weaponMismatch, formBlocked }) => ({ id, requiresWeapon, weaponMismatch, formBlocked }))

  it('武器限制：列出要求的武器類型，手上武器不符才標 weaponMismatch', () => {
    expect(rows(createFormGame(field(), { skills }, armed))[0]).toEqual({ id: 'smash', requiresWeapon: ['bow'], weaponMismatch: true, formBlocked: false })
    expect(rows(createFormGame(field(), { skills }, bowed))[0]).toEqual({ id: 'smash', requiresWeapon: ['bow'], weaponMismatch: false, formBlocked: false })
    expect(rows(createFormGame(field(), { skills }, armed))[1]).toEqual({ id: 'rally', requiresWeapon: [], weaponMismatch: false, formBlocked: false })
  })

  it('形態讓武器視為徒手時標 weaponMismatch；形態封鎖時職業技能標 formBlocked、進入形態的技能不標', () => {
    const game = createFormGame(field(), { skills }, bowed)
    transform(game, 'scrollOne', 'beast')

    expect(rows(game).map(({ id, weaponMismatch, formBlocked }) => [id, weaponMismatch, formBlocked])).toEqual([['smash', true, true], ['rally', false, true], ['guard', false, true], ['awaken', false, false], ['mask', false, false]])
  })
})
