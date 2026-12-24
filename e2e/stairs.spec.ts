import { expect, test, type Page } from '@playwright/test'
import { canSee } from '../src/core/sight'
import { stairsSightRange } from '../src/core/stairs'
import { gateTo, landing, routeOf } from '../src/core/test-places'
import { huntWorld } from '../src/data/hunts'
import { clickTile, loadSave, snapshotOf, wardenSave, worldPoint } from './support'

const stairs = gateTo('dungeon', 'foundry').at
const entry = landing('field', 'dungeon')

async function openAtlas(page: Page) {
  await page.keyboard.press('g')
  const atlas = page.getByRole('dialog', { name: '世界地圖' })
  await expect(atlas).toBeVisible()
  return atlas
}

test('沒找到下樓口前：小地圖不標，世界地圖只留一行不能點的文字，引路與其他樓層頁面也不帶往它', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'dungeon', ...entry } }))
  const minimap = page.getByRole('region', { name: '小地圖' })
  await expect(minimap).toContainText('地城')
  await expect(minimap.getByText('廢爐鍛坊')).toHaveCount(0)

  const atlas = await openAtlas(page)
  await expect(atlas.getByRole('button', { name: '下樓口：尚未找到' })).toBeDisabled()
  await expect(atlas.getByRole('button', { name: /進入 廢爐鍛坊/ })).toHaveCount(0)
  await expect(atlas.locator('.chart .stamp.exit')).toHaveCount(2)

  const floors = atlas.getByRole('group', { name: '地城區域' })
  await floors.getByRole('button', { name: '廢爐鍛坊' }).click()
  await expect(atlas.getByRole('button', { name: '下樓口：尚未找到' })).toBeDisabled()
  await expect(atlas.getByRole('button', { name: /沉鐘墓廊/ }).and(atlas.locator('aside button'))).toHaveCount(0)
  await expect(atlas.getByRole('button', { name: '預覽進入 地城' })).toBeVisible()
  await expect(atlas.locator('.depart')).toHaveCount(0)

  await floors.getByRole('button', { name: '沉鐘墓廊' }).click()
  await expect(atlas.locator('.depart')).toHaveCount(0)
  await expect(atlas.getByRole('button', { name: '下樓口：尚未找到' })).toBeDisabled()
})

test('走近看到下樓口：訊息欄提示，小地圖與世界地圖標出，點了自動走過去', async ({ page }) => {
  const map = huntWorld.maps.dungeon
  const route = routeOf(map, entry, stairs)
  const seen = route.findIndex(tile => canSee(map, tile, stairs, stairsSightRange))
  await loadSave(page, wardenSave({ player: { mapId: 'dungeon', ...route[seen - 2] } }))
  const minimap = page.getByRole('region', { name: '小地圖' })
  await expect(minimap).toContainText('地城')
  await expect(minimap.getByText('廢爐鍛坊')).toHaveCount(0)
  expect((await snapshotOf(page)).foundStairs).toEqual([])

  await clickTile(page, await worldPoint(page, 'dungeon', route[seen]))

  await expect(page.getByRole('log', { name: '訊息欄' })).toContainText('已找到通往廢爐鍛坊的下樓口')
  await expect(minimap.getByText('廢爐鍛坊')).toHaveCount(1)
  const atlas = await openAtlas(page)
  await expect(atlas.getByRole('button', { name: '下樓口：尚未找到' })).toHaveCount(0)
  await expect(atlas.locator('.chart .stamp.exit')).toHaveCount(3)
  await atlas.getByRole('button', { name: '進入 廢爐鍛坊' }).click()
  await expect.poll(async () => (await snapshotOf(page)).player.destination).toEqual(stairs)
})

test('存檔時就站在下樓口旁：角色沒移動，小地圖也標出來', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'dungeon', ...landing('foundry', 'dungeon') } }))

  await expect(page.getByRole('region', { name: '小地圖' }).getByText('廢爐鍛坊')).toHaveCount(1)
})

test('找到過下樓口的角色，從其他樓層引路照常走向它', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'dungeon', ...entry }, foundStairs: ['dungeon'] }))
  const atlas = await openAtlas(page)
  await atlas.getByRole('group', { name: '地城區域' }).getByRole('button', { name: '廢爐鍛坊' }).click()

  await atlas.getByRole('button', { name: '走向廢爐鍛坊出口' }).click()

  await expect.poll(async () => (await snapshotOf(page)).player.destination).toEqual(stairs)
})

test('廢爐鍛坊的 2×3 下樓口也要走近看到才標出', async ({ page }) => {
  const map = huntWorld.maps.foundry
  const gate = gateTo('foundry', 'crypt').at
  const route = routeOf(map, landing('dungeon', 'foundry'), gate)
  const cells = map.portals.filter(portal => portal.to === 'crypt')
  const seen = route.findIndex(tile => cells.some(cell => canSee(map, tile, cell.at, stairsSightRange)))
  await loadSave(page, wardenSave({ player: { mapId: 'foundry', ...route[seen - 2] } }))
  const minimap = page.getByRole('region', { name: '小地圖' })
  await expect(minimap).toContainText('廢爐鍛坊')
  await expect(minimap.getByText('沉鐘墓廊')).toHaveCount(0)

  await clickTile(page, await worldPoint(page, 'foundry', route[seen]))

  await expect(page.getByRole('log', { name: '訊息欄' })).toContainText('已找到通往沉鐘墓廊的下樓口')
  await expect(minimap.getByText('沉鐘墓廊')).toHaveCount(1)
})
