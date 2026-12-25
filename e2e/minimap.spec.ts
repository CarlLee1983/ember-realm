import { expect, test } from '@playwright/test'
import { landing } from '../src/core/test-places'
import { loadSave, walkThroughPortal, wardenSave, fieldEntrance, fieldNorthGate } from './support'

test('小地圖跟隨角色換區，顯示區內座標並可收合', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'field', ...fieldEntrance } }))
  const map = page.getByRole('region', { name: '小地圖' })
  await expect(map).toContainText('41, 1')
  await map.getByRole('button', { name: '收合小地圖' }).click()
  await expect(map.getByRole('img')).toBeHidden()
  await walkThroughPortal(page, fieldNorthGate, 'town')
  await expect(map).toContainText('爐火鎮 11, 18')
  await map.getByRole('button', { name: '展開小地圖' }).click()
  await expect(map.getByRole('img')).toBeVisible()
})

test('地城入口兩個相鄰格只標一個野外出口，背包開啟時讓位', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 })
  const entry = landing('field', 'dungeon')
  await loadSave(page, wardenSave({ player: { mapId: 'dungeon', ...entry } }))
  const map = page.getByRole('region', { name: '小地圖' })
  await expect(map).toContainText(`地城 ${entry.x}, ${entry.y}`)
  await expect(map.getByText('野外', { exact: true })).toHaveCount(1)
  await expect(map.getByText('野外', { exact: true })).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Tab')
  await expect(map).toBeHidden()
  await page.keyboard.press('Tab')
  await expect(map).toBeVisible()
})
