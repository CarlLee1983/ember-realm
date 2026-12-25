import { expect, test } from '@playwright/test'
import { world } from '../src/data/world'
import { beside } from '../src/core/test-places'
import { clickNpc, loadSave, messagesOf, snapshotOf, wardenSave } from './support'

const ferryman = world.maps.ferry!.npcs.find(npc => npc.id === 'ferry-ferryman')!
const pier = { mapId: 'ferry', ...beside(world.maps.ferry!, ferryman.at) }
const withGold = (gold: number) => wardenSave({ player: pier, visitedSettlements: ['ember-hearth', 'ember-ferry'], inventory: { ...wardenSave().inventory, gold } })

test('向渡口船夫買船票：取消不扣錢，確認後付 300 金幣到引燈港', async ({ page }) => {
  await loadSave(page, withGold(1000))

  await clickNpc(page, 'ferry-ferryman')
  const boat = page.getByRole('dialog', { name: '航線' })
  await expect(boat.getByRole('heading', { name: '渡口船夫' })).toBeVisible()
  await expect(boat.getByTestId('ferry-passage')).toContainText('引燈港')
  await expect(boat.getByTestId('ferry-fare')).toHaveText('300 金幣')

  await boat.getByRole('button', { name: '搭船到引燈港' }).click()
  const confirm = page.getByRole('dialog', { name: '確認搭船' })
  await expect(confirm).toContainText('付 300 金幣買船票，搭船到引燈港？')
  await confirm.getByRole('button', { name: '取消' }).click()
  await expect(confirm).toHaveCount(0)
  expect(await snapshotOf(page)).toMatchObject({ mapId: 'ferry', inventory: { gold: 1000 } })

  await boat.getByRole('button', { name: '搭船到引燈港' }).click()
  await confirm.getByRole('button', { name: '確認搭船' }).click()

  await expect.poll(async () => (await snapshotOf(page)).mapId).toBe('port')
  await expect.poll(async () => (await snapshotOf(page)).inventory.gold).toBe(700)
  await expect.poll(() => messagesOf(page)).toContain('你搭船到了引燈港，花費 300 金幣')
  await expect.poll(() => page.evaluate(() => window.__ember!.drawnMapId())).toBe('port')
  await expect(boat).toHaveCount(0)
})

test('金幣不足：按鈕停用並寫出差額', async ({ page }) => {
  await loadSave(page, withGold(120))

  await clickNpc(page, 'ferry-ferryman')
  const boat = page.getByRole('dialog', { name: '航線' })
  await expect(boat.getByTestId('ferry-short')).toHaveText('還差 180 金幣')
  await expect(boat.getByRole('button', { name: '搭船到引燈港' })).toBeDisabled()
  expect(await snapshotOf(page)).toMatchObject({ mapId: 'ferry', inventory: { gold: 120 } })
})
