import { expect, test } from '@playwright/test'
import { enterSelectedCharacter, clickNpc, clickTile, createCharacter, loadSave, noGear, openGame, snapshotOf, walkTo, wardenSave, worldPoint, fieldEntrance } from './support'

type Inventory = Awaited<ReturnType<typeof snapshotOf>>['inventory']
const held = (bag: Inventory, id: string) => bag.pack.find(row => row.item.id === id)?.quantity ?? 0

test('新角色喝兩種藥水步行出城，擊倒甲蟲自動收取甲殼，重開後可用戒指往返一次', async ({ page, context }) => {
  await openGame(page)
  await page.getByRole('radio', { name: '女' }).click()
  await createCharacter(page)
  await page.keyboard.press('Digit3')
  await page.keyboard.press('Digit7')
  await expect(page.locator('[data-status^="buff:item:"]')).toHaveCount(2)
  expect(await snapshotOf(page)).toMatchObject({ mapId: 'town', spaceId: 'overland' })
  await walkTo(page, await worldPoint(page, 'field', fieldEntrance))
  const field = await snapshotOf(page)
  expect(field).toMatchObject({ mapId: 'field', spaceId: 'overland' })
  const beetle = field.monsters.find(m => m.kind === 'ash-beetle')
  if (!beetle) throw new Error('野外入口沒有灰燼甲蟲')
  await clickTile(page, beetle)
  await expect.poll(async () => held((await snapshotOf(page)).inventory, 'ash-shell'), { timeout: 20_000 }).toBe(1)
  expect((await snapshotOf(page)).monsters.some(m => m.id === beetle.id)).toBe(false)
  expect(await page.evaluate(() => window.__ember!.hud().floats)).not.toContainEqual(expect.stringMatching(/^[-−]?\d+$/))

  // 野外怪物會巡邏，另外點一格地面可能點到正好走到那裡的怪（變成攻擊牠，停在旁邊）。記點直接用打完甲蟲站定的那一格。
  await expect.poll(async () => (await snapshotOf(page)).player.destination).toBeNull()
  const { x, y } = (await snapshotOf(page)).player
  const point = { x, y }
  const origin = await worldPoint(page, 'field', { x: 0, y: 0 })
  const mark = { x: x - origin.x, y: y - origin.y }
  const hunt = await snapshotOf(page)
  await page.close()
  const next = await context.newPage()
  await next.goto('/')
  await enterSelectedCharacter(next)
  const restored = await snapshotOf(next)
  expect(restored).toMatchObject({ mapId: 'field', player: point, character: { gender: 'female' } })
  expect(held(restored.inventory, 'ash-shell')).toBe(1)
  for (const name of ['綠色藥水', '勇氣藥水']) {
    const before = hunt.buffs.find(buff => buff.name === name)
    const after = restored.buffs.find(buff => buff.name === name)
    if (!before || !after) throw new Error(`續玩前後缺少${name}效果`)
    expect(after.remainingMs).toBeGreaterThan(0)
    expect(after.remainingMs).toBeGreaterThan(before.remainingMs - 10_000)
    expect(after.remainingMs).toBeLessThanOrEqual(before.remainingMs)
  }
  await next.keyboard.press('KeyR')
  await expect.poll(async () => (await snapshotOf(next)).mapId).toBe('town')
  await next.reload()
  await enterSelectedCharacter(next)
  expect(await snapshotOf(next)).toMatchObject({ mapId: 'town', hearthMark: { mapId: 'field', ...mark } })
  await next.keyboard.press('KeyR')
  await expect.poll(async () => (await snapshotOf(next)).mapId).toBe('field')
  const returned = await snapshotOf(next)
  expect(returned.player).toMatchObject(point)
  expect(returned.hearthMark).toBeUndefined()
})

test('重開保留甲殼護胸追蹤，全選雜物只賣多餘甲殼，鍛刃師用保留材料製作', async ({ page }) => {
  await loadSave(page, wardenSave({
    player: { mapId: 'town', x: 29, y: 5 },
    inventory: { gold: 20, pack: [{ itemId: 'ash-shell', enhancement: 0, quantity: 6 }], ...noGear },
  }))
  const shop = page.locator('.trade-shop')
  const vest = 'carapace-vest'
  const selectRecipe = async () => {
    await shop.locator('[data-control=craft]').click()
    await shop.locator('[data-recipe=carapace-vest]').click()
  }
  await clickNpc(page, 'hearth-smith')
  await selectRecipe()
  await shop.locator('[data-control=smith-track]').click()
  await page.keyboard.press('Escape')
  const tracker = page.getByRole('button', { name: '製作追蹤' })
  await expect(tracker).toBeVisible()
  await page.reload()
  await enterSelectedCharacter(page)
  expect((await snapshotOf(page)).trackedRecipeId).toBe(vest)
  await expect(tracker).toContainText('甲殼護胸')
  await clickNpc(page, 'hearth-smith')
  await shop.locator('[data-control=sell]').click()
  await shop.getByRole('button', { name: '全選可售雜物' }).click()
  await expect(shop.getByRole('spinbutton', { name: '灰燼甲殼 數量' })).toHaveValue('2')
  await shop.getByRole('button', { name: '賣出灰燼甲殼' }).click()
  expect(held((await snapshotOf(page)).inventory, 'ash-shell')).toBe(4)
  await selectRecipe()
  await shop.getByRole('button', { name: '製作甲殼護胸', exact: true }).click()
  await expect(shop.locator('.smith-actions')).toContainText('已製作 甲殼護胸 ×1')
  const crafted = await snapshotOf(page)
  expect(crafted.inventory.gold).toBe(2)
  expect(held(crafted.inventory, 'ash-shell')).toBe(0)
  expect(held(crafted.inventory, vest)).toBe(1)
  expect(crafted.trackedRecipeId).toBeUndefined()
})
