import { describe, expect, it } from 'vitest'
import type { GameEvent } from '../../core/events'
import { describeEvent } from '../messages'
import { skills } from '../../data/skills'
import { cueFor, enemyCastCue, playerCastCue } from './cues'

describe('施法音色', () => {
  it('所有可施放的法術都有聲音，物理招式保留原有的弓箭與刀刃聲', () => {
    for (const [id, skill] of Object.entries(skills)) {
      expect(!!playerCastCue(skill), id).toBe(!!skill.spell)
    }
    expect(playerCastCue(skills.firebolt)).toBe('cast-fire')
    expect(playerCastCue(skills.frostbind)).toBe('cast-ice')
    expect(playerCastCue(skills.hush)).toBe('cast-hex')
    expect(playerCastCue(skills.mend)).toBe('cast-heal')
    expect(playerCastCue(skills['lamp-ward'])).toBe('cast-ward')
    expect(playerCastCue(skills['lamp-wisp'])).toBe('cast-arcane')
    expect(playerCastCue(undefined)).toBeNull()
  })

  it('前搖和出招分開，地獄犬有專屬的吸氣和吐火聲，物理踐踏沒有咒語聲', () => {
    expect(enemyCastCue('hellhound', '獄火吐息', true)).toBe('hound-inhale')
    expect(enemyCastCue('hellhound', '獄火吐息', false)).toBe('hound-fire')
    expect(enemyCastCue('forge-colossus', '熔鐵崩震', true)).toBe('cast-warning')
    expect(enemyCastCue('forge-colossus', '熔鐵崩震', false)).toBe('cast-fire')
    expect(enemyCastCue('forge-colossus', '鐵足踐踏', true)).toBeNull()
    expect(enemyCastCue('marsh-hydra', '九首毒涎', false)).toBe('cast-venom')
    expect(enemyCastCue('storm-manta', '驚雷', false)).toBe('cast-storm')
    expect(enemyCastCue('ash-priest', '滯燼詛咒', false)).toBe('cast-ice')
    expect(enemyCastCue('ink-owl', '鴞鳴', false)).toBe('cast-hex')
  })
})

const dropped = (rarity: 'common' | 'rare' | 'epic'): GameEvent => ({
  type: 'loot-dropped',
  groundItemId: 1,
  x: 3,
  y: 4,
  loot: { kind: 'item', itemId: 'brood-maul', name: '巢母重錘', rarity, enhancement: 0, quantity: 1 },
})

describe('值得提示的掉落：稀有與史詩的音效與訊息', () => {
  it('稀有掉落播稀有音效，史詩掉落播史詩音效，普通掉落沒有聲音', () => {
    expect(cueFor(dropped('rare'))).toBe('rare-drop')
    expect(cueFor(dropped('epic'))).toBe('epic-drop')
    expect(cueFor(dropped('common'))).toBeNull()
  })

  it('史詩掉落的訊息比稀有更醒目，普通掉落沒有訊息', () => {
    expect(describeEvent(dropped('rare'), () => '')?.text).toBe('【稀有掉寶】巢母重錘掉在地上了！')
    expect(describeEvent(dropped('epic'), () => '')?.text).toBe('★★【史詩掉寶】巢母重錘掉在地上了！★★')
    expect(describeEvent(dropped('common'), () => '')).toBeNull()
  })
})

describe('傳送音效', () => {
  it('回城卷與戒指有各自的聲音，戒指往返共用同一聲音', () => {
    expect(cueFor({ type: 'returned-to-settlement', at: { x: 2, y: 0 } })).toBe('recall')
    expect(cueFor({ type: 'returned-to-settlement', at: { x: 2, y: 0 }, source: 'hearth-ring' })).toBe('hearth')
    expect(cueFor({ type: 'returned-to-hunt', at: { x: 5, y: 9 }, mapId: 'wild', name: '野外', x: 1, y: 2 })).toBe('hearth')
  })

  it('只有傳送師與燼符成交才播據點聲，開清單和發現據點保持安靜', () => {
    expect(cueFor({ type: 'teleport-list-opened' })).toBeNull()
    expect(cueFor({ type: 'settlement-discovered', settlementId: 'town', name: '城鎮' })).toBeNull()
    const trip = { type: 'teleported', at: { x: 2, y: 0 }, fromMapId: 'wild', settlementId: 'town', name: '城鎮' } as const
    expect(cueFor({ ...trip, source: 'teleporter', gold: 100 })).toBe('waystone')
    expect(cueFor({ ...trip, source: 'charm', gold: 0 })).toBe('waystone')
  })
})
