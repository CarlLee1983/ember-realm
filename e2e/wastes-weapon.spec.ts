import { expect, test } from '@playwright/test'
import { clickTile, loadSave, noGear, snapshotOf, wardenSave, worldPoint } from './support'

test('40 級守爐衛讀回 +10 餘燼長劍，裝備顯示攻擊 +50，普攻鏽爪蜥的訊息與扣血相符', async ({ page }) => {
  await loadSave(page, wardenSave({
    version: 8,
    character: { ...wardenSave().character, level: 40, highestLevel: 40, unspentPoints: 11, hp: 500, mp: 140 },
    player: { mapId: 'wastes', x: 13, y: 44 },
    inventory: {
      gold: 0, pack: [], ammo: null,
      equipment: {
        ...noGear.equipment,
        weapon: [{ itemId: 'cinder-blade', enhancement: 10 }],
        body: [{ itemId: 'windstone-plate', enhancement: 4 }],
      },
    },
  }))
  const target = await worldPoint(page, 'wastes', { x: 12, y: 44 })
  const before = await snapshotOf(page)
  expect(before.character).toMatchObject({ level: 40, attributes: { str: 14 }, derived: { meleeDamage: 65 } })
  expect(before.buffs).toHaveLength(0)
  expect(before.form).toBeNull()
  const enemy = before.monsters.find(m => m.kind === 'rust-claw' && m.x === target.x && m.y === target.y)
  if (!enemy) throw new Error('鏽蝕荒原 (12, 44) 找不到鏽爪蜥')
  expect(enemy.hp).toBe(440)

  await page.keyboard.press('KeyE')
  const gear = page.getByRole('dialog', { name: '裝備', exact: true })
  await gear.getByTestId('slot-weapon').click()
  await expect(gear).toContainText(/\+10 餘燼長劍.*武器攻擊 \+50/)
  await page.keyboard.press('KeyE')
  await expect(gear).toBeHidden()

  await page.evaluate(() => window.__ember!.forceRandom(0))
  await clickTile(page, enemy)
  // 固定命中且傷害浮動為 -2。一起讀訊息與 HP，慢幀跨過多刀也能核對。
  await expect.poll(() => page.evaluate(id => {
    const game = window.__ember!
    const hits = game.messages().filter(message => message === '你攻擊鏽爪蜥，造成 43 點傷害')
    const monster = game.snapshot().monsters.find(m => m.id === id)
    return hits.length && monster ? (440 - monster.hp) / hits.length : 0
  }, enemy.id)).toBe(43)
})
