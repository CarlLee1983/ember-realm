import { expect, test } from '@playwright/test'
import { landing } from '../src/core/test-places'
import { world } from '../src/data/world'
import { loadSave, messagesOf, snapshotOf, wardenSave, worldPoint, enterSelectedCharacter } from './support'

const notice = '地城格局已改變，你回到了本層入口'
const continentNotice = '大陸地形已改變，你回到了本區入口'

test('改版前留在野外的存檔載入後站在本區入口並看到提示，重新載入後不再提示', async ({ page }) => {
  const { continentLayoutVersion: _, ...old } = wardenSave({ player: { mapId: 'field', x: 0, y: 0 } })
  await loadSave(page, old)

  const entrance = await worldPoint(page, 'field', world.maps.field!.entrance!)
  expect(await snapshotOf(page)).toMatchObject({ mapId: 'field', player: entrance })
  await expect.poll(async () => (await messagesOf(page)).filter(text => text === continentNotice)).toHaveLength(1)

  await page.reload()
  await enterSelectedCharacter(page)
  await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(200)
  expect(await snapshotOf(page)).toMatchObject({ mapId: 'field', player: entrance })
  expect(await messagesOf(page)).not.toContain(continentNotice)
})

test('改版前留在地城的存檔載入後站在本層入口並看到提示，重新載入後不再提示', async ({ page }) => {
  const { dungeonLayoutVersion: _, ...old } = wardenSave({ player: { mapId: 'dungeon', x: 0, y: 0 } })
  await loadSave(page, old)

  expect(await snapshotOf(page)).toMatchObject({ mapId: 'dungeon', player: landing('field', 'dungeon') })
  await expect.poll(() => messagesOf(page)).toContain(notice)

  await page.reload()
  await enterSelectedCharacter(page)
  await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(200)
  expect(await snapshotOf(page)).toMatchObject({ mapId: 'dungeon', player: landing('field', 'dungeon') })
  expect(await messagesOf(page)).not.toContain(notice)
})

test('改版前留在熄火礦坑的存檔載入後站在本層入口並看到提示，重新載入後不再提示', async ({ page }) => {
  const { mineLayoutVersion: _, ...old } = wardenSave({ player: { mapId: 'mine', x: 0, y: 0 } })
  await loadSave(page, old)

  expect(await snapshotOf(page)).toMatchObject({ mapId: 'mine', player: landing('wastes', 'mine') })
  await expect.poll(() => messagesOf(page)).toContain(notice)

  await page.reload()
  await enterSelectedCharacter(page)
  await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(200)
  expect(await snapshotOf(page)).toMatchObject({ mapId: 'mine', player: landing('wastes', 'mine') })
  expect(await messagesOf(page)).not.toContain(notice)
})

test('改版前留在熄燈聖殿的存檔載入後站在本層入口並看到提示，重新載入後不再提示', async ({ page }) => {
  const { templeLayoutVersion: _, ...old } = wardenSave({ player: { mapId: 'temple', x: 0, y: 0 } })
  await loadSave(page, old)

  expect(await snapshotOf(page)).toMatchObject({ mapId: 'temple', player: landing('canyon', 'temple') })
  await expect.poll(() => messagesOf(page)).toContain(notice)

  await page.reload()
  await enterSelectedCharacter(page)
  await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(200)
  expect(await snapshotOf(page)).toMatchObject({ mapId: 'temple', player: landing('canyon', 'temple') })
  expect(await messagesOf(page)).not.toContain(notice)
})

test('改版前留在逆潮水道的存檔載入後站在本層入口並看到提示，重新載入後不再提示', async ({ page }) => {
  const { sluiceLayoutVersion: _, ...old } = wardenSave({ player: { mapId: 'sluice', x: 0, y: 0 } })
  await loadSave(page, old)

  expect(await snapshotOf(page)).toMatchObject({ mapId: 'sluice', player: landing('dock', 'sluice') })
  await expect.poll(() => messagesOf(page)).toContain(notice)

  await page.reload()
  await enterSelectedCharacter(page)
  await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(200)
  expect(await snapshotOf(page)).toMatchObject({ mapId: 'sluice', player: landing('dock', 'sluice') })
  expect(await messagesOf(page)).not.toContain(notice)
})

test('改版前留在回燈塔的存檔載入後站在本層入口並看到提示，重新載入後不再提示', async ({ page }) => {
  const { towerLayoutVersion: _, ...old } = wardenSave({ player: { mapId: 'tower', x: 0, y: 0 } })
  await loadSave(page, old)

  expect(await snapshotOf(page)).toMatchObject({ mapId: 'tower', player: landing('sluice', 'tower') })
  await expect.poll(() => messagesOf(page)).toContain(notice)

  await page.reload()
  await enterSelectedCharacter(page)
  await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(200)
  expect(await snapshotOf(page)).toMatchObject({ mapId: 'tower', player: landing('sluice', 'tower') })
  expect(await messagesOf(page)).not.toContain(notice)
})
