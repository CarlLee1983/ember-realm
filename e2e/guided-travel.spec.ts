import { expect, test } from '@playwright/test'
import { toWorld, withOverland } from '../src/core/overland'
import { ferryMap } from '../src/data/ferry-map'
import { huntWorld } from '../src/data/hunts'
import { trainingZones } from '../src/data/zones'
import { workshops } from '../src/smith-sources'
import { clickTile, loadSave, snapshotOf, wardenSave, fieldEntrance } from './support'

// 1 級角色從爐火鎮到餘燼渡，非得穿過野外深處不可。
const zone = trainingZones.find(other => other.id === 'deep-field')!
const levels = 'Lv.' + zone.levels.from + '–' + zone.levels.to
const merchant = ferryMap.npcs.find(npc => npc.role === 'merchant')!
const chandler = workshops.find(shop => shop.mapId === 'ferry')!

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

test('製作追蹤的「走向」也是引路：越級先提示，連點與按住 Enter 不算確認，收合或換地圖就還原', async ({ page }) => {
  // 南城門旁，走幾步就出城。
  await loadSave(page, wardenSave({ player: { mapId: 'town', x: 11, y: 17 }, resumeEffects: { trackedRecipeId: 'carapace-vest', buffs: [], cooldowns: [] } }))
  const tracker = page.getByRole('region', { name: '製作進度' })
  const toggle = tracker.getByRole('button', { name: '製作追蹤' })
  const go = tracker.getByRole('button', { name: '走向' + chandler.name, exact: true })
  const confirm = tracker.getByRole('button', { name: '仍要出發' })
  const warning = tracker.getByRole('status')
  const still = async () => expect((await snapshotOf(page)).player).toMatchObject({ destination: null, interactTarget: null })
  await toggle.click()

  await go.dblclick()

  await expect(warning).toContainText(zone.name + '（' + levels + '）')
  await expect(confirm).toBeVisible()
  await still()
  await toggle.click()
  await toggle.click()
  await expect(confirm).toHaveCount(0)
  await expect(warning).not.toContainText(zone.name)

  await go.focus()
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(confirm).toBeFocused()
  await still()

  // 走出南城門就換了地圖。
  await clickTile(page, toWorld(withOverland(huntWorld), 'field', fieldEntrance))
  await expect.poll(async () => (await snapshotOf(page)).mapId).toBe('field')
  await expect(confirm).toHaveCount(0)

  await go.click()
  await confirm.click()

  await expect.poll(async () => (await snapshotOf(page)).player.interactTarget).toBe(chandler.npcId)
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
})
