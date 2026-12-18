import { describe, expect, it } from 'vitest'
import { companionKinds } from '../data/companions'
import { forms } from '../data/forms'
import { goldArt, itemArt, monsterArt, monsterScale, npcArt, playerArt, skillArt, terrainArt, terrainMaterials } from '../data/art'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import { skills } from '../data/skills'
import { world } from '../data/world'

/**
 * 美術資料表與正式內容、public/art/ 裡的檔案三方一致：新怪物、道具、技能沒配圖、
 * 表裡寫了不存在的檔、檔案沒人用，都在這裡擋下。圖長什麼樣由 e2e/art.spec.ts 看。
 */

const files = new Set(Object.keys(import.meta.glob('/public/art/**/*.png')).map(path => path.replace('/public/art/', '').replace('.png', '')))
const listed = [...Object.values(terrainArt).flat(), ...terrainMaterials, playerArt, ...Object.values(npcArt), ...Object.values(monsterArt), ...Object.values(itemArt), goldArt, ...Object.values(skillArt)]
const npcRoles = new Set(Object.values(world.maps).flatMap(map => map.npcs.map(npc => npc.role)))
const terrains = new Set(Object.values(world.maps).flatMap(map => map.terrain.flat()))

describe('美術資料表', () => {
  it('每種怪物、道具、技能、NPC 身分、地形都有圖', () => {
    expect(Object.keys(monsterArt).sort()).toEqual(Object.keys(monsterKinds).sort())
    expect(Object.keys(itemArt).sort()).toEqual(Object.keys(items).sort())
    expect(Object.keys(skillArt).sort()).toEqual(Object.keys(skills).sort())
    expect([...npcRoles].filter(role => !(role in npcArt))).toEqual([])
    expect([...terrains].filter(terrain => !(terrain in terrainArt))).toEqual([])
  })

  it('表裡列的路徑都有檔案，public/art/ 裡的檔案也都被表列到', () => {
    expect(listed.filter(path => !files.has(path))).toEqual([])
    expect([...files].filter(path => !listed.includes(path))).toEqual([])
  })

  it('圖鑑示範中的每件道具都有高解析圖和原尺寸備援圖', () => {
    const detail = import.meta.glob('/public/detail/items/*.png')
    const standard = import.meta.glob('/public/illustrations/items/*.png')
    expect(Object.keys(items).filter(id => !(`/public/detail/items/${id}.png` in detail))).toEqual([])
    expect(Object.keys(items).filter(id => !(`/public/illustrations/items/${id}.png` in standard))).toEqual([])
  })

  it('每個同伴種類（召喚物與傭兵）與每個形態借用的外觀都是有圖的怪物種類', () => {
    const borrowed = [...Object.entries(companionKinds).map(([id, kind]) => [`同伴 ${id}`, kind.art]), ...Object.entries(forms).map(([id, form]) => [`形態 ${id}`, form.art])]

    expect(borrowed.filter(([, art]) => !(art! in monsterArt))).toEqual([])  })

  it('各種怪物用不同的圖，一眼分得出來；每個道具用不同的圖示', () => {
    expect(new Set(Object.values(monsterArt)).size).toBe(Object.keys(monsterKinds).length)
    expect(new Set(Object.values(itemArt)).size).toBe(Object.keys(items).length)
  })

  it('放大倍數只列在有圖的怪物上，正好是每一隻首領種類放大成 2 倍', () => {
    expect(Object.keys(monsterScale).filter(kind => !(kind in monsterArt))).toEqual([])
    const bosses = Object.entries(monsterKinds).filter(([, kind]) => kind.boss !== undefined).map(([id]) => id)
    expect(Object.keys(monsterScale).sort()).toEqual(bosses.sort())
    for (const kind of bosses) expect(monsterScale[kind], kind).toBe(2)
  })
})
