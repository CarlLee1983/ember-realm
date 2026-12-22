import { expect, test } from '@playwright/test'
import { loadSave, noGear, snapshotOf, wardenSave } from './support'

test('移入與鍵盤聚焦只預覽，選取後小視窗直接看差值，穿上不代選下一件', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 432 })
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 0, pack: [
    { itemId: 'hp-potion', quantity: 2 },
    { itemId: 'rusty-sword', quantity: 1 },
    { itemId: 'cinder-blade', quantity: 1 },
  ] } }))
  await page.keyboard.press('KeyE')
  await page.keyboard.press('Tab')
  const bag = page.getByRole('dialog', { name: '背包' })
  const potion = bag.getByRole('button', { name: 'HP 藥水', exact: true })
  const sword = bag.getByRole('button', { name: '生鏽短劍', exact: true })
  const tip = page.getByRole('tooltip')
  await potion.click()
  await sword.hover()
  await expect(tip).toContainText(/生鏽短劍.*近戰傷害 \+2.*雙擊穿上/)
  await expect(tip).toBeInViewport({ ratio: 1 })
  await expect(potion).toHaveAttribute('aria-pressed', 'true')
  await page.mouse.move(1, 1)
  await expect(tip).toHaveCount(0)
  await bag.getByRole('button', { name: '餘燼長劍', exact: true }).focus()
  await expect(tip).toContainText(/餘燼長劍.*等級不足.*15/)
  await expect(potion).toHaveAttribute('aria-pressed', 'true')
  await sword.click()
  const summary = bag.getByTestId('pack-deltas')
  await expect(summary).toContainText('近戰傷害 15 → 17 (+2)')
  await expect(summary).toBeInViewport({ ratio: 1 })
  await sword.dblclick()
  await expect(page.getByTestId('slot-weapon')).toHaveAccessibleName(/生鏽短劍/)
  await expect(bag.getByRole('button', { pressed: true })).toHaveCount(0)
  await expect(tip).toHaveCount(0)
  await potion.hover()
  await expect(tip).toContainText(/HP 藥水.*回復 HP 50/)
  expect((await snapshotOf(page)).inventory.pack[0].quantity).toBe(2)
  await page.keyboard.press('Tab')
  await expect(tip).toHaveCount(0)
})

test('指定戒指 2 時比較與連續替換都維持同一格', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: {
    ...noGear, gold: 0, pack: [{ itemId: 'hearth-ring', quantity: 1 }],
    equipment: { ...noGear.equipment, ring: [{ itemId: 'copper-ring', enhancement: 0 }, { itemId: 'ash-signet', enhancement: 0 }] },
  } }))
  await page.keyboard.press('KeyE')
  await page.keyboard.press('Tab')
  const second = page.getByTestId('slot-ring-1')
  await second.click()
  const bag = page.getByRole('dialog', { name: '背包' })
  const ring = bag.getByRole('button', { name: '歸途戒指', exact: true })
  await ring.hover()
  await expect(page.getByRole('tooltip')).toContainText(/戒指2.*灰燼印戒.*防禦 -1.*傷害減免 -1/)
  await ring.click()
  await expect(bag.getByTestId('pack-deltas')).toContainText(/戒指2.*防禦 .*\(-1\).*傷害減免 .*\(-1\)/)
  await ring.dblclick()
  await expect(second).toHaveAccessibleName(/歸途戒指/)
  await bag.getByRole('button', { name: '灰燼印戒', exact: true }).dblclick()
  await expect(second).toHaveAccessibleName(/灰燼印戒/)
  await expect(page.getByTestId('slot-ring-0')).toHaveAccessibleName(/銅戒指/)

  await ring.dragTo(second)
  await expect(second).toHaveAccessibleName(/歸途戒指/)
  await expect(bag.getByRole('button', { pressed: true })).toHaveCount(0)
  await bag.getByRole('button', { name: '灰燼印戒', exact: true }).dblclick()
  await expect(second).toHaveAccessibleName(/灰燼印戒/)
  await second.dblclick()
  await expect(second).toHaveAccessibleName(/空/)
  await expect(bag.getByRole('button', { name: '灰燼印戒', exact: true })).toBeVisible()
})

test('指定相同銅戒指替換戒指 2，移入與選取都顯示屬性不變', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: {
    ...noGear, gold: 0, pack: [{ itemId: 'copper-ring', quantity: 1 }],
    equipment: { ...noGear.equipment, ring: [null, { itemId: 'copper-ring', enhancement: 0 }] },
  } }))
  await page.keyboard.press('KeyE')
  await page.keyboard.press('Tab')
  await page.getByTestId('slot-ring-1').click()
  const ring = page.getByRole('button', { name: '銅戒指', exact: true })
  await ring.hover()
  await expect(page.getByRole('tooltip')).toContainText(/戒指2.*銅戒指.*屬性不變/)
  await ring.click()
  await expect(page.getByTestId('pack-deltas')).toContainText(/戒指2.*屬性不變/)
})
