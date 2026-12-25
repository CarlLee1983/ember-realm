import { expect, test } from '@playwright/test'
import { loadSave, wardenSave } from './support'

test('玩家站在野外不動時，多隻被動甲蟲會錯開散步，腳點和走路影格一起變化', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'field', x: 36, y: 10 } }))
  const result = await page.evaluate(async () => {
    const game = window.__ember!
    const start = game.snapshot()
    const beetles = start.monsters.filter(m => m.kind === 'ash-beetle' && !m.boss && m.behaviour === 'passive')
    const visible = new Set<number>()
    const starts = new Map<number, number>()
    const departures = new Map<number, number>()
    const first = new Map<number, { x: number; y: number; index: number; pixels: string }>()
    let walking = false
    let stationary = true
    let elapsed = 0
    while (elapsed < 10_000) {
      await new Promise(requestAnimationFrame)
      const { timeMs, player, monsters } = game.snapshot()
      elapsed = timeMs - start.timeMs
      stationary &&= player.x === start.player.x && player.y === start.player.y && player.target === null
      const art = game.art()
      for (const origin of beetles) {
        const m = monsters.find(other => other.id === origin.id)
        if (!m || m.mode !== 'idle' || m.hp <= 0) continue
        const point = game.clientPointOf(m)
        if (point.x < 40 || point.x > innerWidth - 40 || point.y < 100 || point.y > innerHeight * 0.8) continue
        const frame = art.monsterFrames[m.id]
        if (!frame?.shadow || !frame.sheet.startsWith('frames/monsters/ash-beetle')) continue
        const { x, y } = frame.shadow
        if (Math.abs(x - (m.x - m.y) * 32) > 1 || Math.abs(y - (m.x + m.y) * 16) > 1) continue
        visible.add(m.id)
        const distance = Math.hypot(m.x - origin.x, m.y - origin.y)
        if (distance > 0 && !starts.has(m.id)) starts.set(m.id, elapsed)
        if (distance >= 0.75) departures.set(m.id, starts.get(m.id)!)
        // 圖集 0–7 是走路格。比對實際角色畫布，排除只有姿勢標記或整張圖平移。
        if (walking || art.monsterPoses[m.id] !== 'move' || frame.index < 0 || frame.index > 7) continue
        const before = first.get(m.id)
        if (!before) first.set(m.id, { x, y, index: frame.index, pixels: frame.canvas.toDataURL() })
        else if (departures.has(m.id) && before.index !== frame.index && Math.hypot(x - before.x, y - before.y) > 4) {
          walking = before.pixels !== frame.canvas.toDataURL()
        }
      }
      if (walking && new Set(departures.values()).size >= 2) break
    }
    return { map: start.mapId, stationary, visible: visible.size, departures: [...departures.values()], walking }
  })
  expect(result.map).toBe('field')
  expect(result.stationary).toBe(true)
  expect(result.visible).toBeGreaterThanOrEqual(2)
  expect(result.departures.length).toBeGreaterThanOrEqual(2)
  expect(new Set(result.departures).size).toBeGreaterThanOrEqual(2)
  expect(result.walking).toBe(true)
})
