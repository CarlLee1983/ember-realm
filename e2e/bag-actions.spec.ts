import { expect, test, type Locator, type Page } from '@playwright/test'
import { clickNearestMonster, clickNpc, emptyHotbar, fieldNorthGate, loadSave, noGear, snapshotOf, wardenSave } from './support'

const potion = 'hp-potion'
const potionName = 'HP 藥水'

const bagSave = (pack: readonly object[], extra: Readonly<Record<string, unknown>> = {}) => wardenSave({
  inventory: { gold: 0, pack, ...noGear },
  hotbar: [{ kind: 'item', itemId: potion }, ...emptyHotbar.slice(1)],
  ...extra,
})

/** 受傷的守爐衛：按 1 一定喝得掉快捷欄的藥水，背包內容跟著改變。 */
const hurt = { character: { ...wardenSave().character, hp: 40 } }

async function openBag(page: Page, save: object) {
  await loadSave(page, save)
  await page.keyboard.press('Tab')
  return page.getByRole('dialog', { name: '背包' })
}

const tileOf = (bag: Locator, name: string) => bag.getByRole('button', { name, exact: true })
const namesOf = (bag: Locator) => bag.getByTestId('pack-item').evaluateAll(tiles => tiles.map(tile => tile.getAttribute('aria-label')))
const packOf = async (page: Page) => (await snapshotOf(page)).inventory.pack.map(({ item, quantity }) => [item.id, quantity])
const twoFrames = (page: Page) => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

test('丟棄堆疊道具：可以輸入數量或選全部，訊息寫出丟了幾件', async ({ page }) => {
  const bag = await openBag(page, bagSave([{ itemId: 'ash-arrow', quantity: 40 }, { itemId: 'ash-shell', quantity: 3 }]))
  const dialog = page.getByRole('dialog', { name: '確認丟棄' })
  const count = dialog.getByRole('spinbutton', { name: '數量' })
  const confirm = dialog.getByRole('button', { name: '確認丟棄' })

  await tileOf(bag, '灰燼箭').click()
  await bag.getByRole('button', { name: '丟棄灰燼箭' }).click()
  await expect(count).toHaveValue('1')
  await expect(dialog).toContainText('持有 40 件')
  for (const bad of ['', '0', '41', '1.5']) {
    await count.fill(bad)
    await expect(confirm).toBeDisabled()
  }
  await count.fill('7')
  await confirm.click()
  await expect(tileOf(bag, '灰燼箭')).toHaveText('33')
  await expect(bag.getByRole('status')).toHaveText('已丟棄 灰燼箭 7 件')

  await tileOf(bag, '灰燼箭').click()
  await bag.getByRole('button', { name: '丟棄灰燼箭' }).click()
  await dialog.getByRole('button', { name: '選取全部數量' }).click()
  await expect(count).toHaveValue('33')
  await confirm.click()
  await expect(tileOf(bag, '灰燼箭')).toHaveCount(0)
  await expect(bag.getByRole('status')).toHaveText('已丟棄 灰燼箭 33 件')
  expect((await snapshotOf(page)).groundItems.map(({ loot }) => loot.kind === 'item' && loot.quantity)).toEqual([7, 33])
})

test('丟棄數量框用鍵盤走完：Tab 在框內循環，停用的按鈕不吃焦點', async ({ page }) => {
  const bag = await openBag(page, bagSave([{ itemId: 'ash-shell', quantity: 3 }]))
  await tileOf(bag, '灰燼甲殼').click()
  await bag.getByRole('button', { name: '丟棄灰燼甲殼' }).click()
  const dialog = page.getByRole('dialog', { name: '確認丟棄' })
  const stops = [
    dialog.getByRole('spinbutton', { name: '數量' }), dialog.getByRole('button', { name: '增加數量' }),
    dialog.getByRole('button', { name: '選取全部數量' }), dialog.getByRole('button', { name: '取消' }),
    dialog.getByRole('button', { name: '確認丟棄' }),
  ]
  await expect(dialog.getByRole('button', { name: '取消' })).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  for (const stop of stops) {
    await expect(stop).toBeFocused()
    await page.keyboard.press('Tab')
  }
  await dialog.getByRole('button', { name: '增加數量' }).focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('spinbutton', { name: '數量' })).toHaveValue('3')
  await expect(dialog.getByRole('spinbutton', { name: '數量' })).toBeFocused()
})

test('只有一件時丟棄維持原本的確認，不出現數量框', async ({ page }) => {
  const bag = await openBag(page, bagSave([{ itemId: 'ash-shell', quantity: 1 }]))
  await tileOf(bag, '灰燼甲殼').click()
  await bag.getByRole('button', { name: '丟棄灰燼甲殼' }).click()
  const dialog = page.getByRole('dialog', { name: '確認丟棄' })
  await expect(dialog).toContainText('確定丟棄「灰燼甲殼」')
  await expect(dialog.getByRole('spinbutton')).toHaveCount(0)
  await dialog.getByRole('button', { name: '確認丟棄' }).click()
  await expect(bag.getByRole('status')).toHaveText('已丟棄 灰燼甲殼 1 件')
})

test('拖一格到另一格就排到那個位置，拖到空格排到最後', async ({ page }) => {
  const bag = await openBag(page, bagSave([{ itemId: potion, quantity: 2 }, { itemId: 'rusty-sword', quantity: 1 }, { itemId: 'ash-shell', quantity: 3 }]))

  await tileOf(bag, '灰燼甲殼').dragTo(tileOf(bag, potionName))
  await expect.poll(() => namesOf(bag)).toEqual(['灰燼甲殼', potionName, '生鏽短劍'])

  await tileOf(bag, '灰燼甲殼').dragTo(bag.locator('span.fb-tile').first())
  await expect.poll(() => namesOf(bag)).toEqual([potionName, '生鏽短劍', '灰燼甲殼'])
  expect(await packOf(page)).toEqual([[potion, 2], ['rusty-sword', 1], ['ash-shell', 3]])
})

test('分類篩選中拖放以看得到的目標格為準', async ({ page }) => {
  const bag = await openBag(page, bagSave([{ itemId: 'return-scroll', quantity: 1 }, { itemId: 'ash-shell', quantity: 3 }, { itemId: potion, quantity: 2 }]))
  await bag.getByRole('combobox', { name: '道具分類' }).selectOption('consumable')
  await tileOf(bag, potionName).dragTo(tileOf(bag, '回城卷軸'))
  await bag.getByRole('combobox', { name: '道具分類' }).selectOption('')
  await expect.poll(() => namesOf(bag)).toEqual([potionName, '回城卷軸', '灰燼甲殼'])
})

test('拖放中背包內容改變，仍移動原本抓的那一件', async ({ page }) => {
  const bag = await openBag(page, bagSave([{ itemId: potion, quantity: 1 }, { itemId: 'ash-shell', quantity: 3 }, { itemId: 'rusty-sword', quantity: 1 }], hurt))
  const drag = await page.evaluateHandle(() => new DataTransfer())
  const source = (await tileOf(bag, '生鏽短劍').elementHandle())!
  await source.dispatchEvent('dragstart', { dataTransfer: drag })
  await page.keyboard.press('Digit1')
  await expect(tileOf(bag, potionName)).toHaveCount(0)
  expect(await source.evaluate(node => node.isConnected)).toBe(true)
  await tileOf(bag, '灰燼甲殼').dispatchEvent('dragover', { dataTransfer: drag })
  await tileOf(bag, '灰燼甲殼').dispatchEvent('drop', { dataTransfer: drag })
  await expect.poll(() => namesOf(bag)).toEqual(['生鏽短劍', '灰燼甲殼'])
})

test('倉庫存入模式中拖放不排序', async ({ page }) => {
  await loadSave(page, bagSave([{ itemId: potion, quantity: 2 }, { itemId: 'rusty-sword', quantity: 1 }]))
  await clickNpc(page, 'storekeeper')
  const bag = page.getByRole('dialog', { name: '背包' })
  await tileOf(bag, '生鏽短劍').dragTo(tileOf(bag, potionName))
  await twoFrames(page)
  expect(await packOf(page)).toEqual([[potion, 2], ['rusty-sword', 1]])
})

test('倉庫存入模式中雜物格不能拖', async ({ page }) => {
  await loadSave(page, bagSave([{ itemId: 'ash-shell', quantity: 2 }]))
  await clickNpc(page, 'storekeeper')
  await expect(tileOf(page.getByRole('dialog', { name: '背包' }), '灰燼甲殼')).toHaveAttribute('draggable', 'false')
})

test('拖放中同名限時道具到期，不移錯另一件', async ({ page }) => {
  const bag = await openBag(page, bagSave([{ itemId: 'ember-waymark', quantity: 1, remainingMs: 4_000 }, { itemId: 'ash-shell', quantity: 3 }, { itemId: 'ember-waymark', quantity: 1, remainingMs: 600_000 }]))
  const drag = await page.evaluateHandle(() => new DataTransfer())
  await bag.getByTestId('pack-item').first().dispatchEvent('dragstart', { dataTransfer: drag })
  await expect(bag.getByTestId('pack-item')).toHaveCount(2, { timeout: 15_000 })
  const last = bag.locator('span.fb-tile').first()
  await last.dispatchEvent('dragover', { dataTransfer: drag })
  await last.dispatchEvent('drop', { dataTransfer: drag })
  await expect(bag.getByRole('status')).toHaveText('背包內容變了，請再拖一次')
  expect(await namesOf(bag)).toEqual(['灰燼甲殼', '引路燼符'])
})

test('賣單與強化點選中拖放不排序', async ({ page }) => {
  await loadSave(page, bagSave([{ itemId: potion, quantity: 2 }, { itemId: 'rusty-sword', quantity: 1 }, { itemId: 'weapon-enhance-scroll', quantity: 1 }]))
  const before = [[potion, 2], ['rusty-sword', 1], ['weapon-enhance-scroll', 1]]
  await clickNpc(page, 'merchant')
  await page.getByRole('button', { name: '賣出', exact: true }).click()
  const bag = page.getByRole('dialog', { name: '背包' })
  await tileOf(bag, '生鏽短劍').dragTo(tileOf(bag, potionName))
  await twoFrames(page)
  expect(await packOf(page)).toEqual(before)

  await page.getByRole('button', { name: '購買', exact: true }).click()
  await tileOf(bag, '武器強化卷軸').dblclick()
  await expect(bag).toHaveAttribute('data-mode', 'enhance')
  await tileOf(bag, '生鏽短劍').dragTo(tileOf(bag, potionName))
  await twoFrames(page)
  expect(await packOf(page)).toEqual(before)
})

test('焦點所在的使用鈕變成停用時，焦點留在資訊卡上', async ({ page }) => {
  const bag = await openBag(page, bagSave([{ itemId: 'hearth-cake', quantity: 3 }], {
    character: { ...wardenSave().character, satiety: 990 },
    hotbar: [{ kind: 'item', itemId: 'hearth-cake' }, ...emptyHotbar.slice(1)],
  }))
  await bag.getByTestId('pack-item').click()
  const card = bag.getByRole('group', { name: '道具資訊' })
  const use = card.getByRole('button', { name: /^使用/ })
  await use.focus()
  await page.keyboard.press('Digit1')
  await expect(use).toBeDisabled()
  await expect(card).toBeFocused()
})

test('按在格子上時背包內容改變，放開仍算點到', async ({ page }) => {
  const bag = await openBag(page, bagSave([{ itemId: potion, quantity: 3 }, { itemId: 'ash-shell', quantity: 3 }], hurt))
  await tileOf(bag, '灰燼甲殼').hover()
  await page.mouse.down()
  await page.keyboard.press('Digit1')
  await expect(tileOf(bag, potionName)).toHaveText('2')
  await twoFrames(page)
  await page.mouse.up()
  await expect(bag.getByRole('group', { name: '道具資訊' })).toContainText('灰燼甲殼')
  await expect(tileOf(bag, '灰燼甲殼')).toHaveAttribute('aria-pressed', 'true')
})

test('鍵盤焦點停在格子上時背包內容改變，仍是同一格拿著焦點', async ({ page }) => {
  const bag = await openBag(page, bagSave([{ itemId: potion, quantity: 3 }, { itemId: 'ash-shell', quantity: 3 }], hurt))
  const tile = (await tileOf(bag, '灰燼甲殼').elementHandle())!
  await tile.focus()
  await page.keyboard.press('Digit1')
  await expect(tileOf(bag, potionName)).toHaveText('2')
  expect(await tile.evaluate(node => node === document.activeElement)).toBe(true)
})

/** 限時道具跨過整分鐘時背包視窗會更新一次：不用任何輸入就能讓開著的資訊卡重畫。 */
const ticking = [{ itemId: potion, quantity: 3 }, { itemId: 'ash-shell', quantity: 3 }, { itemId: 'ember-waymark', quantity: 1, remainingMs: 64_000 }]

async function nextMinute(page: Page) {
  await expect.poll(async () => (await snapshotOf(page)).inventory.pack.at(-1)!.remainingMs!, { timeout: 15_000 }).toBeLessThan(60_000)
  await twoFrames(page)
}

test('焦點在快捷欄下拉選單時背包更新，選單與選的值都留著', async ({ page }) => {
  const bag = await openBag(page, bagSave(ticking))
  await tileOf(bag, potionName).click()
  const select = bag.getByRole('combobox', { name: potionName + '要設到的快捷欄格' })
  await select.selectOption('3')
  await select.focus()
  const node = (await select.elementHandle())!
  await nextMinute(page)
  expect(await node.evaluate(element => element === document.activeElement)).toBe(true)
  await expect(select).toHaveValue('3')
})

test('按在資訊卡按鈕上時背包更新，放開仍生效', async ({ page }) => {
  const bag = await openBag(page, bagSave(ticking))
  await tileOf(bag, '灰燼甲殼').click()
  await bag.getByRole('button', { name: '丟棄灰燼甲殼' }).hover()
  await page.mouse.down()
  await nextMinute(page)
  await page.mouse.up()
  await expect(page.getByRole('dialog', { name: '確認丟棄' })).toBeVisible()
})

/** 1 級、差 10 點經驗升級的角色站在野外北門口：打倒第一隻甲蟲就同時升級、自動撿到甲殼。 */
const fighting = (character: object, inventory: object) => bagSave([], {
  character: { ...wardenSave().character, exp: 1490, ...character },
  player: { mapId: 'field', x: fieldNorthGate.x, y: fieldNorthGate.y + 1 },
  inventory: { gold: 0, ...noGear, ...inventory },
  learnedSkills: [],
  rates: { exp: 20, gold: 1, drop: 1 },
})

const shells = async (page: Page) => (await snapshotOf(page)).inventory.pack.find(({ item }) => item.id === 'ash-shell')!.quantity

async function selectWhileAttacking(page: Page, save: object, name: string) {
  await loadSave(page, save)
  await page.evaluate(() => window.__ember!.forceRandom(0))
  const target = await clickNearestMonster(page)
  await expect.poll(async () => (await snapshotOf(page)).player.target).toBe(target.id)
  await page.keyboard.press('Tab')
  const bag = page.getByRole('dialog', { name: '背包' })
  await tileOf(bag, name).click()
  // 點背包道具不會讓角色停手：除非那隻怪已經倒下，目標仍是牠。
  const { player, monsters } = await snapshotOf(page)
  expect(player.target === target.id || !monsters.some(monster => monster.id === target.id)).toBe(true)
  return bag
}

async function expectStillSelected(page: Page, bag: Locator, name: string) {
  await twoFrames(page)
  await expect(tileOf(bag, name)).toHaveAttribute('aria-pressed', 'true')
  await expect(bag.getByRole('group', { name: '道具資訊' })).toContainText(name)
}

test('攻擊中擊倒、自動撿取、升級、受傷喝藥：選中的堆疊道具數量變動，資訊卡與選取都留著', async ({ page }) => {
  const bag = await selectWhileAttacking(page,
    fighting({ hp: 60 }, { pack: [{ itemId: potion, quantity: 3 }, { itemId: 'ash-shell', quantity: 3 }] }), '灰燼甲殼')
  const tile = (await tileOf(bag, '灰燼甲殼').elementHandle())!
  const drop = (await bag.getByRole('button', { name: '丟棄灰燼甲殼' }).elementHandle())!

  await expect.poll(() => shells(page), { timeout: 30_000 }).toBeGreaterThan(3)
  await expect.poll(async () => (await snapshotOf(page)).character!.level).toBe(2)
  await expectStillSelected(page, bag, '灰燼甲殼')
  expect(await tile.evaluate(node => node === document.activeElement)).toBe(true)
  expect(await drop.evaluate(node => node.isConnected)).toBe(true)

  await tileOf(bag, potionName).click()
  await page.keyboard.press('Digit1')
  await expect(tileOf(bag, potionName)).toHaveText('2')
  await expectStillSelected(page, bag, potionName)
})

test('獵燼者邊射邊看箭矢：彈藥減少、撿取、升級時資訊卡與選取都留著', async ({ page }) => {
  const bag = await selectWhileAttacking(page, fighting(
    { classId: 'ashhunter', hp: 80, mp: 40, attributes: { str: 9, dex: 16, con: 10, int: 8, spi: 9 } },
    { pack: [{ itemId: 'ash-arrow', quantity: 40 }, { itemId: 'ash-shell', quantity: 3 }], equipment: { ...noGear.equipment, weapon: [{ itemId: 'ash-bow', enhancement: 0 }] }, ammo: { itemId: 'ash-arrow', quantity: 200 } }), '灰燼箭')

  await expect.poll(async () => (await snapshotOf(page)).inventory.ammo!.quantity, { timeout: 30_000 }).toBeLessThan(200)
  await expect.poll(() => shells(page), { timeout: 30_000 }).toBeGreaterThan(3)
  await expect.poll(async () => (await snapshotOf(page)).character!.level).toBe(2)
  await expectStillSelected(page, bag, '灰燼箭')
})

test('雙擊變身卷軸打開形態選單，卷軸不消耗；提示寫明雙擊用途，三連擊不關掉選單', async ({ page }) => {
  const bag = await openBag(page, bagSave([{ itemId: 'transform-scroll-1', quantity: 2 }]))
  const tile = tileOf(bag, '一階變身卷軸')
  await tile.hover()
  await expect(page.getByRole('tooltip')).toContainText('雙擊選擇變身形態')
  await tile.click()
  await expect(bag.getByRole('group', { name: '道具資訊' })).toContainText('雙擊選擇變身形態')

  await tile.dblclick({ delay: 40 })
  const menu = page.getByRole('dialog', { name: '選擇形態' })
  await expect(menu).toBeVisible()
  await tile.click({ clickCount: 3, delay: 40 })
  await expect(menu).toBeVisible()
  expect(await packOf(page)).toEqual([['transform-scroll-1', 2]])
  expect((await snapshotOf(page)).form).toBeNull()
})

test('邊打邊看背包時點怪物、快捷欄藥水和地面：指令照常生效，資訊卡與選取都留著', async ({ page }) => {
  await loadSave(page, fighting({ hp: 60 }, { pack: [{ itemId: potion, quantity: 3 }, { itemId: 'ash-shell', quantity: 3 }] }))
  await page.keyboard.press('Tab')
  const bag = page.getByRole('dialog', { name: '背包' })
  await tileOf(bag, '灰燼甲殼').click()

  const target = await clickNearestMonster(page)
  expect((await snapshotOf(page)).player.target).toBe(target.id)
  await expectStillSelected(page, bag, '灰燼甲殼')

  await page.locator('.shortcut-grid button').first().click()
  await expect(tileOf(bag, potionName)).toHaveText('2')
  await expectStillSelected(page, bag, '灰燼甲殼')

  // 由離怪物最遠的方向試起；那一格走不過去就換下一個方向。
  const grounds = await page.evaluate(() => {
    const scene = window.__ember!
    const { player, monsters } = scene.snapshot()
    const foes = monsters.map(monster => scene.clientPointOf(monster))
    const clearance = (at: { x: number; y: number }) => Math.min(...foes.map(foe => Math.hypot(foe.x - at.x, foe.y - at.y)))
    return [[3, 0], [-3, 0], [0, 3], [0, -3]]
      .map(([dx, dy]) => scene.clientPointOf({ x: Math.round(player.x) + dx!, y: Math.round(player.y) + dy! }))
      .sort((a, b) => clearance(b) - clearance(a))
  })
  let moving = false
  for (const ground of grounds) {
    await page.mouse.click(ground.x, ground.y)
    await twoFrames(page)
    const { player } = await snapshotOf(page)
    if ((moving = player.target === null && player.destination !== null)) break
  }
  expect(moving).toBe(true)
  await expectStillSelected(page, bag, '灰燼甲殼')
})

test('資訊卡仍會收起：×、Esc、同一視窗的空白格、新開視窗、點其他視窗、關背包', async ({ page }) => {
  const bag = await openBag(page, bagSave([{ itemId: 'ash-shell', quantity: 3 }]))
  const tile = tileOf(bag, '灰燼甲殼')
  const card = bag.getByRole('group', { name: '道具資訊' })
  const dismissedBy = async (act: () => Promise<unknown>) => {
    await tile.click()
    await expect(card).toBeVisible()
    await act()
    await expect(card).toHaveCount(0)
    await expect(tile).toHaveAttribute('aria-pressed', 'false')
  }

  await dismissedBy(() => card.getByRole('button', { name: '收起道具資訊' }).click())
  await dismissedBy(() => page.keyboard.press('Escape'))
  await dismissedBy(() => bag.locator('span.fb-tile').first().click())
  await dismissedBy(() => page.keyboard.press('KeyE'))
  await dismissedBy(() => page.getByRole('dialog', { name: '裝備' }).getByRole('heading').click())

  await tile.click()
  await page.keyboard.press('Tab')
  await expect(bag).toHaveCount(0)
  await page.keyboard.press('Tab')
  await expect(tile).toHaveAttribute('aria-pressed', 'false')
  await expect(card).toHaveCount(0)
})

test('手滑拖一下：放回原位、取消或沒放成，資訊卡與選取都留著，拖放中不跳卡', async ({ page }) => {
  const bag = await openBag(page, bagSave([{ itemId: 'rusty-sword', quantity: 1 }, { itemId: potion, quantity: 3 }], hurt))
  await page.keyboard.press('KeyE')
  const card = bag.getByRole('group', { name: '道具資訊' })
  await tileOf(bag, potionName).click()
  await card.getByRole('button', { name: '使用' + potionName }).click()
  const used = '已使用 HP 藥水 · 剩 2 瓶'
  await expect(bag.getByRole('status')).toHaveText(used)

  const started = await page.evaluateHandle(() => {
    const count = { drags: 0 }
    document.addEventListener('dragstart', () => { count.drags++ }, true)
    return count
  })
  const box = (await tileOf(bag, potionName).boundingBox())!
  await page.mouse.move(box.x + 8, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width - 8, box.y + box.height / 2, { steps: 4 })
  await page.mouse.up()
  expect(await started.evaluate(count => count.drags)).toBe(1)
  await expectStillSelected(page, bag, potionName)
  // 排序成立才會清掉狀態列，放回原位不算。
  await expect(bag.getByRole('status')).toHaveText(used)

  await tileOf(bag, potionName).dragTo(bag.getByRole('heading'))
  await expectStillSelected(page, bag, potionName)

  await tileOf(bag, '生鏽短劍').click()
  await tileOf(bag, '生鏽短劍').dragTo(page.getByTestId('slot-body'))
  await expect(page.getByTestId('slot-body')).toHaveAccessibleName(/空/)
  await expectStillSelected(page, bag, '生鏽短劍')

  const drag = await page.evaluateHandle(() => new DataTransfer())
  await tileOf(bag, '生鏽短劍').dispatchEvent('dragstart', { dataTransfer: drag })
  await page.keyboard.press('Digit1')
  await expect(tileOf(bag, potionName)).toHaveText('', { useInnerText: true })
  await twoFrames(page)
  await expect(card).toHaveCount(0)
  await tileOf(bag, '生鏽短劍').dispatchEvent('dragend', { dataTransfer: drag })
  await expectStillSelected(page, bag, '生鏽短劍')
})

test('排序成立後選取跟著原本那一件；沒選道具時排序不跳卡', async ({ page }) => {
  const sword = { itemId: 'rusty-sword', quantity: 1 }
  const bag = await openBag(page, bagSave([sword, { itemId: 'ash-shell', quantity: 3 }, sword]))
  const card = bag.getByRole('group', { name: '道具資訊' })
  const tiles = bag.getByTestId('pack-item')
  const pressed = () => tiles.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-pressed') === 'true'))
  const empty = bag.locator('span.fb-tile').first()

  await tiles.first().click()
  await tiles.first().dragTo(empty)
  await expect.poll(() => namesOf(bag)).toEqual(['灰燼甲殼', '生鏽短劍', '生鏽短劍'])
  await expect.poll(pressed).toEqual([false, false, true])
  await expect(card).toContainText('生鏽短劍')

  await tileOf(bag, '灰燼甲殼').dragTo(empty)
  await expect.poll(() => namesOf(bag)).toEqual(['生鏽短劍', '生鏽短劍', '灰燼甲殼'])
  await expect.poll(pressed).toEqual([false, true, false])
  await expect(card).toContainText('生鏽短劍')

  await page.keyboard.press('Escape')
  await tileOf(bag, '灰燼甲殼').dragTo(tiles.first())
  await expect.poll(() => namesOf(bag)).toEqual(['灰燼甲殼', '生鏽短劍', '生鏽短劍'])
  await twoFrames(page)
  await expect(card).toHaveCount(0)
  expect(await pressed()).toEqual([false, false, false])
})

/** 記下每個按鍵有沒有被遊戲接手；F5 沒被接手就會重新載入頁面。 */
async function watchKeys(page: Page) {
  const keys = await page.evaluateHandle(() => {
    const handled: [string, boolean][] = []
    window.addEventListener('keydown', event => handled.push([event.code, event.defaultPrevented]), true)
    return handled
  })
  return () => keys.evaluate(handled => handled)
}

const potions = async (page: Page) => (await snapshotOf(page)).inventory.pack.find(({ item }) => item.id === potion)?.quantity ?? 0

/** 點角色腳下的地面：不走動也不點到別的東西。 */
async function clickOwnTile(page: Page) {
  const at = await page.evaluate(() => window.__ember!.clientPointOf(window.__ember!.snapshot().player))
  await page.mouse.click(at.x, at.y)
}

test('在資訊卡的下拉選單停過焦點後點場景：卡片與選取留著，快捷鍵立刻可用', async ({ page }) => {
  const bag = await openBag(page, bagSave([{ itemId: potion, quantity: 3 }], hurt))
  await tileOf(bag, potionName).click()
  const select = bag.getByRole('combobox', { name: potionName + '要設到的快捷欄格' })
  await select.focus()
  await clickOwnTile(page)
  await expectStillSelected(page, bag, potionName)
  await expect(select).not.toBeFocused()

  const handled = await watchKeys(page)
  await page.keyboard.press('F5')
  await expect.poll(() => potions(page)).toBe(2)
  expect(await handled()).toEqual([['F5', true]])
  await page.keyboard.press('Digit1')
  await expect.poll(() => potions(page)).toBe(1)
})

test('點過格子再點場景：Enter、空白鍵不會誤觸格子或卡片上的按鈕', async ({ page }) => {
  const bag = await openBag(page, bagSave([{ itemId: potion, quantity: 3 }, { itemId: 'ash-shell', quantity: 3 }], hurt))
  const card = bag.getByRole('group', { name: '道具資訊' })
  for (const focus of [tileOf(bag, '灰燼甲殼'), card.getByRole('button', { name: '丟棄灰燼甲殼' })]) {
    await tileOf(bag, '灰燼甲殼').click()
    await focus.focus()
    await clickOwnTile(page)
    await expect(focus).not.toBeFocused()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Space')
    await twoFrames(page)
    await expect(page.getByRole('dialog', { name: '確認丟棄' })).toHaveCount(0)
    await expectStillSelected(page, bag, '灰燼甲殼')
    await expect(card).not.toBeFocused()
  }
})

test('商店數量欄停過焦點後點場景，快捷鍵立刻可用', async ({ page }) => {
  await loadSave(page, bagSave([{ itemId: potion, quantity: 3 }], hurt))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await shop.locator('.shop-tile').first().click()
  const count = shop.getByRole('spinbutton', { name: '數量' })
  await count.focus()
  await clickOwnTile(page)
  await expect(count).not.toBeFocused()
  await expect(shop.getByRole('group', { name: '道具資訊' })).toBeVisible()
  await page.keyboard.press('F5')
  await expect.poll(() => potions(page)).toBe(2)
})

test('瀏覽器沒發 dragend（Firefox 搬動來源格子時）資訊卡照樣回來', async ({ page }) => {
  const bag = await openBag(page, bagSave([{ itemId: potion, quantity: 3 }, { itemId: 'ash-shell', quantity: 3 }]))
  const card = bag.getByRole('group', { name: '道具資訊' })
  const drag = await page.evaluateHandle(() => new DataTransfer())
  await tileOf(bag, '灰燼甲殼').click()

  await tileOf(bag, '灰燼甲殼').dispatchEvent('dragstart', { dataTransfer: drag })
  await tileOf(bag, potionName).dispatchEvent('dragover', { dataTransfer: drag })
  await tileOf(bag, potionName).dispatchEvent('drop', { dataTransfer: drag })
  await expect.poll(() => namesOf(bag)).toEqual(['灰燼甲殼', potionName])
  await expectStillSelected(page, bag, '灰燼甲殼')

  // 取消的拖放沒有 drop，下一次按下指標時收尾。
  await tileOf(bag, '灰燼甲殼').dispatchEvent('dragstart', { dataTransfer: drag })
  await expect(card).toHaveCount(0)
  await clickOwnTile(page)
  await expectStillSelected(page, bag, '灰燼甲殼')
})

test('兩把同名劍拖一把去穿上：拖的是選中那把就清掉選取，拖別件不動選取', async ({ page }) => {
  const sword = { itemId: 'rusty-sword', quantity: 1 }
  const bag = await openBag(page, bagSave([sword, sword, { itemId: 'ash-shell', quantity: 3 }]))
  await page.keyboard.press('KeyE')
  const card = bag.getByRole('group', { name: '道具資訊' })
  const tiles = bag.getByTestId('pack-item')

  await tiles.first().click()
  await tiles.first().dragTo(page.getByTestId('slot-weapon'))
  await expect(tiles).toHaveCount(2)
  await twoFrames(page)
  await expect(card).toHaveCount(0)
  await expect(tileOf(bag, '生鏽短劍')).toHaveAttribute('aria-pressed', 'false')

  await tileOf(bag, '灰燼甲殼').click()
  await tileOf(bag, '生鏽短劍').dragTo(page.getByTestId('slot-weapon'))
  await expectStillSelected(page, bag, '灰燼甲殼')
})
