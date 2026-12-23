import { expect, test } from '@playwright/test'
import { clickNpc, loadSave, noGear, snapshotOf, wardenSave } from './support'

test.use({ viewport: { width: 960, height: 540 } })

test('雙擊背包整疊存入且免費，單擊只看說明，雙擊倉庫不取出', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 100, pack: [
    { itemId: 'ash-shell', quantity: 5 }, { itemId: 'rusty-sword', enhancement: 7, quantity: 1 }, { itemId: 'moth-dust', quantity: 2 },
  ] } }))
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  const bag = page.getByRole('dialog', { name: '背包' })
  await expect(vault.getByRole('status')).toHaveText('雙擊背包道具整疊存入，每次取出 50 金幣')
  await bag.getByRole('button', { name: '灰燼甲殼', exact: true }).click()
  expect((await snapshotOf(page)).storage).toEqual([])
  await page.keyboard.press('Escape')
  await bag.getByRole('button', { name: '灰燼甲殼', exact: true }).dblclick({ delay: 70 })
  await expect(vault.getByRole('status')).toHaveText('已存入 灰燼甲殼 ×5')
  // 短劍補到同一格，隔開連點防護的 300 毫秒才算新的操作。
  await page.waitForTimeout(350)
  await bag.getByRole('button', { name: '+7 生鏽短劍', exact: true }).dblclick()
  await expect(vault.getByRole('status')).toHaveText('已存入 +7 生鏽短劍 ×1')
  const stored = await snapshotOf(page)
  expect(stored.storage.map(({ item, quantity }) => [item.id, item.enhancement, quantity])).toEqual([['ash-shell', 0, 5], ['rusty-sword', 7, 1]])
  expect(stored.inventory.gold).toBe(100)

  await vault.getByRole('button', { name: '灰燼甲殼', exact: true }).dblclick({ delay: 70 })
  await expect(vault.getByRole('status')).toContainText('請按資訊卡的「取出」')
  const latest = await snapshotOf(page)
  expect(latest.storage).toEqual(stored.storage)
  expect(latest.inventory.gold).toBe(100)
})

test('連點四次只存一疊，不動到補位的道具', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 100, pack: [
    { itemId: 'ash-shell', quantity: 5 }, { itemId: 'moth-dust', quantity: 2 }, { itemId: 'green-potion', quantity: 3 },
  ] } }))
  await clickNpc(page, 'storekeeper')
  await page.getByRole('dialog', { name: '背包' }).getByRole('button', { name: '灰燼甲殼', exact: true }).click({ clickCount: 4, delay: 70 })
  expect((await snapshotOf(page)).storage).toMatchObject([{ item: { id: 'ash-shell' }, quantity: 5 }])
})

test('存入後立刻在同位置重新雙擊，不會存走補位的道具', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 100, pack: [
    { itemId: 'ash-shell', quantity: 5 }, { itemId: 'moth-dust', quantity: 2 },
  ] } }))
  await clickNpc(page, 'storekeeper')
  const shell = page.getByRole('dialog', { name: '背包' }).getByRole('button', { name: '灰燼甲殼', exact: true })
  await expect(shell).toBeVisible()
  const hit = await shell.evaluate(async node => {
    const { left, top } = node.getBoundingClientRect()
    const at = { clientX: left + 20, clientY: top + 20 }
    const twice = () => {
      const target = document.elementFromPoint(at.clientX, at.clientY)!.closest('button')!
      for (const detail of [1, 2]) target.dispatchEvent(new MouseEvent('click', { ...at, detail, bubbles: true }))
      return target.getAttribute('aria-label')
    }
    const first = twice()
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
    return [first, twice()]
  })
  expect(hit).toEqual(['灰燼甲殼', '飛蛾鱗粉'])
  expect((await snapshotOf(page)).storage.map(({ item }) => item.id)).toEqual(['ash-shell'])
})

test('綁定道具與跨格的兩下都不存入', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 100, pack: [
    { itemId: 'ash-shell', quantity: 2 }, { itemId: 'moth-dust', quantity: 3 }, { itemId: 'ember-waymark', quantity: 1, remainingMs: 3_600_000 },
  ] } }))
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  const bag = page.getByRole('dialog', { name: '背包' })
  await bag.getByRole('button', { name: '引路燼符', exact: true }).dblclick({ delay: 70 })
  await expect(vault.getByRole('status')).toHaveText('綁定道具不能存入')
  await bag.getByRole('button', { name: '灰燼甲殼', exact: true }).click()
  await bag.getByRole('button', { name: '飛蛾鱗粉', exact: true }).dispatchEvent('click', { detail: 2 })
  expect((await snapshotOf(page)).storage).toEqual([])
})

test('整疊存入保留追蹤配方的數量，全數被保留時要從資訊卡存', async ({ page }) => {
  await loadSave(page, wardenSave({
    resumeEffects: { trackedRecipeId: 'carapace-vest', buffs: [], cooldowns: [] },
    inventory: { ...noGear, gold: 49, pack: [{ itemId: 'ash-shell', quantity: 7 }] },
  }))
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  const bag = page.getByRole('dialog', { name: '背包' })
  const shell = bag.getByRole('button', { name: '灰燼甲殼', exact: true })
  await shell.dblclick({ delay: 70 })
  await expect(vault.getByRole('status')).toHaveText('已存入 灰燼甲殼 ×3')
  await expect(bag.getByRole('button', { name: '存入同類' })).toBeDisabled()
  await page.waitForTimeout(350)
  await shell.dblclick({ delay: 70 })
  await expect(vault.getByRole('status')).toContainText('追蹤中的配方需要 4 件')
  expect((await snapshotOf(page)).storage[0].quantity).toBe(3)
  await bag.getByRole('button', { name: '選取全部數量' }).click()
  await expect(bag.getByRole('group', { name: '道具資訊' })).toContainText('追蹤中的配方需要 4 件')
  await bag.getByRole('button', { name: '存入灰燼甲殼' }).click()
  expect((await snapshotOf(page)).storage[0].quantity).toBe(7)
})

test('存入同類只收倉庫已有的消耗品與雜物，長按 Enter 後焦點留在背包', async ({ page }) => {
  await loadSave(page, wardenSave({
    inventory: { ...noGear, gold: 0, pack: [
      { itemId: 'ash-shell', quantity: 5 }, { itemId: 'hp-potion', quantity: 2 }, { itemId: 'moth-dust', quantity: 4 },
      { itemId: 'rusty-sword', quantity: 1 }, { itemId: 'rust-claw-shard', quantity: 1 },
    ] },
    storage: [{ itemId: 'ash-shell', quantity: 1 }, { itemId: 'hp-potion', quantity: 1 }, { itemId: 'rusty-sword', quantity: 1 }, { itemId: 'rust-claw-shard', quantity: 1 }],
  }))
  await clickNpc(page, 'storekeeper')
  const vault = page.getByRole('dialog', { name: '倉庫' })
  const bag = page.getByRole('dialog', { name: '背包' })
  const gather = bag.getByRole('button', { name: '存入同類' })
  await expect(gather).toHaveText('存入同類 2 種')
  await gather.focus()
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(vault.getByRole('status')).toHaveText('已存入同類 2 種')
  await expect(gather).toBeDisabled()
  expect(await bag.evaluate(node => node.contains(document.activeElement))).toBe(true)
  const { inventory, storage } = await snapshotOf(page)
  expect(inventory.pack.map(({ item }) => item.id)).toEqual(['moth-dust', 'rusty-sword', 'rust-claw-shard'])
  expect(storage.slice(0, 2).map(({ item, quantity }) => [item.id, quantity])).toEqual([['ash-shell', 6], ['hp-potion', 3]])
})
