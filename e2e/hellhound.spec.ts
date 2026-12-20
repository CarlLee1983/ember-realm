import { expect, test } from '@playwright/test'
import { clickTile, loadSave, messagesOf, snapshotOf, wardenSave } from './support'

const dungeon = () => wardenSave({
  character: { ...wardenSave().character, level: 15, highestLevel: 15 },
  player: { mapId: 'dungeon', x: 28, y: 23 },
})

test('地獄犬鎖定一條火道，側移後仍朝原處噴火，沒有追蹤彈或傷害', async ({ page }) => {
  await loadSave(page, dungeon())
  const warning = await page.evaluate(() => window.__ember!.hud().warning)
  expect(warning.tiles).toEqual([22, 23, 24, 25].map(y => ({ x: 28, y })))
  await clickTile(page, { x: 27, y: 23 })
  const jet = await page.waitForFunction(() => {
    const game = window.__ember!
    const hound = game.snapshot().monsters.find(m => m.kind === 'hellhound')
    const art = game.art()
    if (!hound || !art.battleFx.visible.includes('hellfire')) return
    return { pose: art.monsterFrames[hound.id]?.index, warning: game.hud().warning.tiles, recent: art.battleFx.recent }
  })
  const { pose, warning: remaining, recent } = (await jet.jsonValue())!
  expect(pose).toBe(13)
  expect(remaining).toEqual([])
  expect(recent).not.toContain('illustrations/effects/bolt')
  expect(recent.slice(recent.indexOf('hellfire') + 1)).toEqual(Array(4).fill('illustrations/effects/enemy-fire'))
  await expect.poll(() => page.evaluate(() => window.__ember!.art().battleFx.active)).toEqual([])
  expect((await snapshotOf(page)).player).toMatchObject({ x: 27, y: 23 })
  expect((await messagesOf(page)).join(' ')).not.toContain('地獄犬的法術擊中你')
  expect(await page.evaluate(() => window.__ember!.audio().cues)).toMatchObject({ 'hound-inhale': 1, 'hound-fire': 1 })
})

test('減少動態時保留獄火預警與四格落點，站在原地仍會中招', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await loadSave(page, dungeon())
  expect((await page.evaluate(() => window.__ember!.hud().warning.tiles))).toHaveLength(4)
  await expect.poll(async () => (await messagesOf(page)).join(' ')).toContain('地獄犬的法術擊中你')
  const effects = await page.evaluate(() => window.__ember!.art().battleFx.recent)
  expect(effects).not.toContain('hellfire')
  expect(effects).not.toContain('illustrations/effects/bolt')
  expect(effects.slice(-4)).toEqual(Array(4).fill('illustrations/effects/enemy-fire'))
})
