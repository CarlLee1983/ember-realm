import { describe, expect, it } from 'vitest'
import { createGame } from './game'
import { parseMap } from './map'
import { mulberry32 } from './random'
import { parseSaveText, serializeSave } from './save'
import { createGameWithCharacter, createTestGame, testItems, testSkills, saveGear, testClasses, gearData } from './test-support'

const savedAt = new Date('2026-12-14T03:04:05.000Z')
const line = parseMap(['..........'], { x: 0, y: 0 })

describe('靜音設定', () => {
  it('新遊戲預設不靜音；set-muted 立即生效並發出 save-due', () => {
    const game = createGameWithCharacter(line)
    expect(game.snapshot().muted).toBe(false)

    expect(game.dispatch({ type: 'set-muted', muted: true })).toEqual({ ok: true })

    expect(game.snapshot().muted).toBe(true)
    expect(game.drainEvents()).toEqual([{ type: 'save-due' }])
  })

  it('值沒有變就不發 save-due，再切回來會發', () => {
    const game = createGameWithCharacter(line)

    game.dispatch({ type: 'set-muted', muted: false })
    expect(game.drainEvents()).toEqual([])

    game.dispatch({ type: 'set-muted', muted: true })
    game.dispatch({ type: 'set-muted', muted: true })
    game.dispatch({ type: 'set-muted', muted: false })
    expect(game.drainEvents()).toEqual([{ type: 'save-due' }, { type: 'save-due' }])
    expect(game.snapshot().muted).toBe(false)
  })

  it('建角前也能靜音（建角畫面就有音樂），建角後存檔帶著這個設定', () => {
    const game = createTestGame(line)

    expect(game.dispatch({ type: 'set-muted', muted: true })).toEqual({ ok: true })
    game.dispatch({ type: 'create-character', classId: 'warden', name: '艾倫', points: { str: 6, dex: 2, con: 4, int: 0, spi: 0 } })

    expect(game.snapshot().muted).toBe(true)
    expect(game.save(savedAt)?.muted).toBe(true)
  })

  it('存出再讀入：靜音與不靜音都和存出時相同，經過 JSON 文字也一樣', () => {
    for (const muted of [true, false]) {
      const game = createGameWithCharacter(line)
      game.dispatch({ type: 'set-muted', muted })
      const save = game.save(savedAt)
      if (!save) throw new Error('已建角的遊戲應該能存檔')

      const parsed = parseSaveText(serializeSave(save), testClasses, saveGear)
      if (!parsed.ok) throw new Error('存檔應該通過驗證')
      const loaded = createGame({ world: { maps: { main: line }, start: 'main', town: 'main' }, random: mulberry32(1), monsterKinds: {}, items: testItems, skills: testSkills, classes: testClasses, ...gearData, save: parsed.save })

      expect(loaded.snapshot().muted).toBe(muted)
    }
  })

  it('存檔缺少 muted 或不是布林：被拒並指出欄位', () => {
    const save = createGameWithCharacter(line).save(savedAt)
    if (!save) throw new Error('已建角的遊戲應該能存檔')
    const { muted: _, ...withoutMuted } = save

    expect(parseSaveText(JSON.stringify(withoutMuted), testClasses, saveGear)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'muted' })
    expect(parseSaveText(JSON.stringify({ ...save, muted: 'yes' }), testClasses, saveGear)).toEqual({ ok: false, reason: 'invalid-structure', detail: 'muted' })
  })
})
