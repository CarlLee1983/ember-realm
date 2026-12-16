import { describe, expect, it } from 'vitest'
import { skills as realSkills } from '../data/skills'
import { createGame } from './game'
import { parseMap } from './map'
import { mulberry32 } from './random'
import { createGameWithCharacter, createGameWithInventory, gearData, noGear, singleMapWorld, testClasses, testItems, testSkills, wearing } from './test-support'

const map = parseMap(['.....'], { x: 0, y: 0 })

describe('回燼反擊要拿雙手刃才放得出來', () => {
  const stance = (worn: ReturnType<typeof wearing>) => {
    const game = createGameWithInventory(map, { gold: 0, pack: [], ...worn }, { skills: { ...testSkills, 'riposte-stance': realSkills['riposte-stance']! }, learned: ['riposte-stance'] })
    game.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'riposte-stance' } })
    return game
  }

  it('徒手與單手劍被拒（weapon-mismatch），不扣 MP、不進冷卻', () => {
    for (const worn of [noGear, wearing({ weapon: 'sword' })]) {
      const game = stance(worn)

      expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: false, reason: 'weapon-mismatch' })

      expect(game.snapshot().character).toMatchObject({ mp: 34 })
      expect(game.snapshot().skills.find(skill => skill.id === 'riposte-stance')).toMatchObject({ cooldownRemainingMs: 0 })
      expect(game.drainEvents()).toEqual([])
    }
  })

  it('持雙手刃放得出來，扣 MP、增益生效', () => {
    const game = stance(wearing({ weapon: 'greatsword' }))

    expect(game.dispatch({ type: 'use-hotbar', slot: 0 })).toEqual({ ok: true })

    expect(game.snapshot().character).toMatchObject({ mp: 4 })
    expect(game.drainEvents().map(event => event.type)).toEqual(['skill-used', 'buff-started'])
  })
})

describe('讀檔只留職業技能清單裡的技能', () => {
  it('存檔的已學技能含別的職業或清單外的技能（資料表有）：讀入時丟掉，也放不上快捷欄', () => {
    const save = createGameWithCharacter(map).save(new Date('2026-12-14T03:04:05.000Z'))
    if (!save) throw new Error('已建角的遊戲應該能存檔')

    const loaded = createGame({ world: singleMapWorld(map), random: mulberry32(1), monsterKinds: {}, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: { ...save, learnedSkills: ['smash', 'thump', 'rally', 'shoot', 'guard'] } })

    expect(loaded.snapshot().skills.map(skill => skill.id)).toEqual(['smash', 'rally', 'guard'])
    expect(loaded.dispatch({ type: 'set-hotbar', slot: 0, entry: { kind: 'skill', skillId: 'thump' } })).toEqual({ ok: false, reason: 'not-learned' })
  })
})
