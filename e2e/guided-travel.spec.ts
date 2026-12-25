import { expect, test } from '@playwright/test'
import { ferryMap } from '../src/data/ferry-map'
import { trainingZones } from '../src/data/zones'
import { loadSave, snapshotOf, wardenSave } from './support'

// 1 級角色從爐火鎮到餘燼渡，非得穿過野外深處不可。
const zone = trainingZones.find(other => other.id === 'deep-field')!
const levels = 'Lv.' + zone.levels.from + '–' + zone.levels.to
const merchant = ferryMap.npcs.find(npc => npc.role === 'merchant')!

test('引路要穿過越級區：先寫明區名與等級，不按不出發，換看別張圖就收掉，按了才走', async ({ page }) => {
  await loadSave(page, wardenSave())
  await page.keyboard.press('g')
  const atlas = page.getByRole('dialog', { name: '世界地圖' })
  await atlas.getByRole('button', { name: '查看' + ferryMap.settlement!.name, exact: true }).click()
  const destination = atlas.getByRole('button', { name: '前往' + merchant.name, exact: true })
  const confirm = atlas.getByRole('button', { name: '仍要出發' })

  await destination.click()

  await expect(atlas.locator('output')).toContainText(zone.name + '（' + levels + '）')
  const before = await snapshotOf(page)
  await page.waitForTimeout(1000)
  expect((await snapshotOf(page)).player).toEqual(before.player)

  await atlas.getByRole('button', { name: '回到目前位置' }).click()
  await expect(confirm).toHaveCount(0)

  await atlas.getByRole('button', { name: '查看' + ferryMap.settlement!.name, exact: true }).click()
  await destination.click()
  await confirm.click()

  await expect(atlas).toBeHidden()
  await expect.poll(async () => (await snapshotOf(page)).player.interactTarget).toBe(merchant.id)
})
