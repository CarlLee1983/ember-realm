import { expect, test } from '@playwright/test'
import { loadSave, snapshotOf, wardenSave } from './support'

test('三隻怪一起追到身旁時，逐隻點選都能切換鎖定劍標和名稱', async ({ page }) => {
  await page.clock.install()
  await loadSave(page, wardenSave({
    player: { mapId: 'vault', x: 9, y: 7 },
    character: { ...wardenSave().character, level: 70, highestLevel: 70, unspentPoints: 20, hp: 500 },
  }), 'swarm')
  await page.clock.pauseAt(new Date(Date.now() + 1000))
  await page.clock.runFor(3000)

  const { monsters, player } = await snapshotOf(page)
  const nearby = monsters.filter(m => Math.hypot(m.x - player.x, m.y - player.y) < 2)
  expect(nearby.map(m => m.name).sort()).toEqual(['熔岩小鬼', '熔岩小鬼', '熔渣蝙蝠'])

  const canvas = page.locator('canvas').first()
  let previousSword = null
  for (const monster of nearby) {
    const foot = await page.evaluate(tile => window.__ember!.clientPointOf(tile), monster)
    await page.mouse.move(foot.x, foot.y - 32)
    await page.clock.runFor(32)
    await expect(canvas).toHaveCSS('cursor', /\/illustrations\/ui\/attack-sword\.png/)
    await page.mouse.click(foot.x, foot.y - 32)
    await page.clock.runFor(48)
    expect((await snapshotOf(page)).player.target).toBe(monster.id)
    const { targetBar, targetSword } = await page.evaluate(() => window.__ember!.art())
    expect(targetBar).toMatchObject({ id: monster.id, name: monster.name })
    expect(targetSword).toMatchObject({ texture: 'items/iron-sword' })
    expect(targetSword).not.toEqual(previousSword)
    previousSword = targetSword
  }
})

test('野狼貼到正後方時，未鎖定的玩家名牌與雙槽也讓出狼頭，回城後復位', async ({ page }) => {
  const save = wardenSave()
  await page.clock.install()
  await loadSave(page, wardenSave({
    player: { mapId: 'field', x: 12, y: 39 },
    character: { ...save.character, level: 70, highestLevel: 70, unspentPoints: 20, hp: 500 },
    inventory: { ...save.inventory, pack: [{ itemId: 'return-scroll', quantity: 1 }] },
    hotbar: save.hotbar.map((_, i) => i === 0 ? { kind: 'item', itemId: 'return-scroll' } : null),
  }))
  await page.clock.pauseAt(new Date(Date.now() + 1000))
  await page.clock.runFor(4000)
  const { monsters, player } = await snapshotOf(page)
  expect(player.target).toBeNull()
  expect(monsters).toContainEqual(expect.objectContaining({ name: '灰燼野狼', x: player.x - 1, y: player.y - 1 }))
  const gap = () => page.evaluate(() => window.__ember!.hud().nameTag.gap)
  expect(await gap()).toBeGreaterThanOrEqual(82)
  await page.keyboard.press('1')
  await page.clock.runFor(500)
  expect((await snapshotOf(page)).mapId).toBe('town')
  expect(await gap()).toBe(67)
})
