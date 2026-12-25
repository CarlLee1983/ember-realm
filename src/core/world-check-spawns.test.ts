import { describe, expect, it } from 'vitest'
import { bossKind, createTestGame, monsterKind } from './test-support'
import { lairSpawn, lairWorld } from './test-worlds'
import type { World } from './world'

const kinds = { dummy: monsterKind(), other: monsterKind({ name: '甲' }), boss: bossKind() }
const build = (world: World, monsterKinds = kinds) => () => createTestGame(world, { monsterKinds })

/** 換掉巢穴地圖的首領生成點清單。 */
const withLairBosses = (world: World, bossSpawns: World['maps'][string]['bossSpawns']): World => {
  const lair = world.maps.lair
  if (!lair) throw new Error('巢穴世界沒有 lair')
  return { ...world, maps: { ...world.maps, lair: { ...lair, bossSpawns } } }
}

describe('世界資料檢查：生成點', () => {
  it('跨區重生計時鍵不可空白、不可與其他獵物或首領重複', () => {
    const quarry = (timerId: string) => ({ kind: 'dummy', at: { x: 3, y: 0 }, timerId })
    for (const id of ['', 'lair-1', 'hunt-a']) {
      const world = lairWorld({ yard: [quarry('hunt-a')], lair: [quarry(id)] })
      expect(build(world)).toThrow(`重生計時 id 空白或重複：${id}`)
    }
  })

  it('重生計時不能使用繼承鍵或存檔無法表示的間隔', () => {
    const quarry = (timerId: string) => lairWorld({ lair: [{ kind: 'dummy', at: { x: 3, y: 0 }, timerId }] })
    expect(build(quarry('constructor'))).toThrow('重生計時 id 不合法')
    const fractional = { ...kinds, dummy: monsterKind({ respawnMs: 60000.5 }) }
    expect(build(quarry('hunt-a'), fractional)).toThrow('重生間隔必須是正整數')
  })

  it('合法的世界建得起來：一般怪淺處在入口附近、首領在最遠處，兩張地圖都有生成點', () => {
    expect(build(lairWorld({ lair: [{ kind: 'dummy', at: { x: 3, y: 0 } }], yard: [{ kind: 'dummy', at: { x: 3, y: 0 } }] }))).not.toThrow()
  })

  it('首領生成點 id 重複（跨地圖也算）、首領生成點的種類沒有首領欄位，建立失敗', () => {
    const world = lairWorld()
    const yard = world.maps.yard
    if (!yard) throw new Error('巢穴世界沒有 yard')
    expect(build({ ...world, maps: { ...world.maps, yard: { ...yard, bossSpawns: [{ ...lairSpawn, at: { x: 4, y: 0 } }] } } })).toThrow('首領生成點 id 重複：lair-1')
    expect(build(withLairBosses(world, [lairSpawn, { id: 'lair-2', kind: 'dummy', at: { x: 10, y: 0 } }]))).toThrow('首領生成點 lair-2 的種類沒有首領欄位：dummy')
  })

  it('一般生成點放首領種類，建立失敗（首領要放在首領生成點）', () => {
    expect(build(lairWorld({ lair: [{ kind: 'boss', at: { x: 10, y: 0 } }] }))).toThrow('放了首領種類')
  })

  it('同一張地圖上的生成點相隔不到 3 格（含首領），建立失敗', () => {
    expect(build(lairWorld({ lair: [{ kind: 'dummy', at: { x: 3, y: 0 } }, { kind: 'dummy', at: { x: 4, y: 0 } }] }))).toThrow('相隔不到 3 格')
    expect(build(lairWorld({ lair: [{ kind: 'dummy', at: { x: 4, y: 0 } }] }))).toThrow('相隔不到 3 格')
  })

  it('生成點的種類不屬於所在的區，建立失敗', () => {
    const world = lairWorld({ lair: [{ kind: 'dummy', at: { x: 3, y: 0 } }] })
    expect(build({ ...world, zones: world.zones.map(zone => ({ ...zone, shallow: ['other'] })) })).toThrow('的種類不屬於所在的練功區 lair-zone')
  })

  it('每區要恰有一個首領生成點：沒有或有兩個都建立失敗', () => {
    const world = lairWorld()
    expect(build(withLairBosses(world, []))).toThrow('練功區 lair-zone 要恰有一個首領生成點，實際有 0 個')
    expect(build(withLairBosses(world, [lairSpawn, { id: 'lair-2', kind: 'boss', at: { x: 10, y: 0 } }]))).toThrow('實際有 2 個')
  })

  it('首領生成點離入口要比同區同地圖所有一般生成點（含溫馴生物）都遠，否則建立失敗', () => {
    expect(build(lairWorld({ lair: [{ kind: 'dummy', at: { x: 10, y: 0 } }] }))).toThrow('首領生成點要比這一區所有一般生成點離入口更遠')
  })

  it('首領遠近與淺深處都從地圖指定的入口起算，不看切換點的落腳點', () => {
    // 淺處怪在東、深處怪在中、首領在西：只有入口指在東端才合法。
    const world = withLairBosses(lairWorld({ lair: [{ kind: 'dummy', at: { x: 10, y: 0 } }, { kind: 'other', at: { x: 4, y: 0 } }] }), [{ ...lairSpawn, at: { x: 1, y: 0 } }])
    const zones = world.zones.map(zone => ({ ...zone, shallow: ['dummy'], deep: ['other'] }))
    const eastEntrance = { ...world, zones, maps: { ...world.maps, lair: { ...world.maps.lair!, entrance: { x: 12, y: 0 } } } }

    expect(build(eastEntrance)).not.toThrow()
    expect(build({ ...world, zones })).toThrow('首領生成點要比這一區所有一般生成點離入口更遠')
  })

  it('淺處怪的生成點要都比深處怪的近，否則建立失敗', () => {
    const world = withLairBosses(lairWorld({ lair: [{ kind: 'dummy', at: { x: 1, y: 0 } }, { kind: 'other', at: { x: 4, y: 0 } }] }), [{ ...lairSpawn, at: { x: 10, y: 0 } }])
    const kindsOf = (shallow: string, deep: string): World => ({ ...world, zones: world.zones.map(zone => ({ ...zone, shallow: [shallow], deep: [deep] })) })
    expect(build(kindsOf('dummy', 'other'))).not.toThrow()
    expect(build(kindsOf('other', 'dummy'))).toThrow('淺處怪生成點離入口要都比深處怪近')
  })
})
