import { describe, expect, it } from 'vitest'
import { classes } from '../data/classes'
import { enhancementData } from '../data/enhancement'
import { equipmentSlots } from '../data/equipment'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import { skills } from '../data/skills'
import { teleportRules } from '../data/teleport'
import { weaponTypes } from '../data/weapons'
import { world } from '../data/world'
import { createGame } from './game'
import { mulberry32 } from './random'

/** 正式資料的傳送內容：傳送費表、限時傳送道具、起始配備與第一據點的傳送師。 */
const newGame = () => createGame({ world, random: mulberry32(1), monsterKinds, items, skills, classes, weaponTypes, equipmentSlots, enhancement: enhancementData })
const waymarks = Object.entries(items).filter(([, item]) => item.use?.kind === 'open-teleport')

describe('傳送資料', () => {
  it('每個據點自帶傳送費 150／600／2000／3000，越遠越貴', () => {
    expect(newGame().snapshot().settlements).toEqual([
      { id: 'ember-hearth', name: '爐火鎮', visited: true, fee: 150, here: true },
      { id: 'ember-ferry', name: '餘燼渡', visited: false, fee: 600, here: false },
      { id: 'ashen-keep', name: '灰冠堡', visited: false, fee: 2000, here: false },
      { id: 'port', name: '引燈港', visited: false, fee: 3000, here: false },
    ])
  })

  it('每個據點都有傳送師：開局就能走到第一個據點的傳送師旁邊（世界載入檢查擋住走不到的 NPC）', () => {
    const teleporters = Object.values(world.maps).flatMap(map => map.npcs.filter(npc => npc.role === 'teleporter'))

    expect(teleporters.map(npc => npc.name)).toEqual(['傳送師', '渡口傳送師', '堡壘傳送師', '引燈港傳送師'])
    expect(() => newGame()).not.toThrow()
  })

  it('限時傳送道具只有一種：綁定、期限 6 遊戲小時、使用只開傳送清單', () => {
    expect(waymarks.map(([id]) => id)).toEqual(['ember-waymark'])
    expect(items['ember-waymark']).toMatchObject({ name: '引路燼符', bound: true, timed: { durationMs: 6 * 60 * 60 * 1000 }, use: { kind: 'open-teleport' } })
    expect(teleportRules.charmDurationMs).toBe(21_600_000)
  })

})
