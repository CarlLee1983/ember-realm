import { expect, test } from '@playwright/test'
import { clickNpc, emptyHotbar, loadSave, noGear, snapshotOf, wardenSave } from './support'

test('雙擊只賣該列一件，已勾選的數量扣一，其他賣單不變', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 20, pack: [
    { itemId: 'rusty-sword', quantity: 1 },
    { itemId: 'ash-shell', quantity: 5 },
  ] } }))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  const sword = shop.getByRole('group', { name: '生鏽短劍 賣出數量', exact: true })
    .getByRole('button', { name: '選擇生鏽短劍' })
  const shell = shop.getByRole('button', { name: '選擇灰燼甲殼' })
  await sword.click()
  await shell.click()
  const count = shop.getByRole('spinbutton', { name: '灰燼甲殼 數量' })
  await count.fill('3')
  await shell.dblclick({ delay: 70 })
  expect((await snapshotOf(page)).inventory.gold).toBe(21)
  await expect(count).toHaveValue('2')
  await expect(sword).toHaveAttribute('aria-pressed', 'true')
  await expect(shop.getByRole('status')).toContainText('已賣出 灰燼甲殼 ×1，獲得 1 金幣')
})

test('兩名同伴同行時可預覽並購買裝備，捲到清單底部雙擊賣出', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 })
  await loadSave(page, wardenSave({
    character: {
      ...wardenSave().character, classId: 'lampbearer', level: 24, highestLevel: 24, hp: 120, mp: 150,
      attributes: { str: 7, dex: 6, con: 8, int: 9, spi: 10 },
    },
    learnedSkills: ['lamp-ward', 'lamp-mend', 'lamp-wisp'],
    companions: [{ kind: 'merc-hearth-blade', power: 1, hp: 105, remainingMs: 30 * 60_000 }],
    hotbar: [{ kind: 'skill', skillId: 'lamp-wisp' }, ...emptyHotbar.slice(1)],
    inventory: { gold: 100, ...noGear, pack: [
      ...Array.from({length: 9}, (_,i) => ({ itemId: 'rusty-sword', enhancement: i+1, quantity: 1 })),
      { itemId:'moth-dust', quantity:3 },
      { itemId: 'ash-shell', quantity: 5 },
    ] },
  }))
  await page.keyboard.press('Digit1')
  await expect(page.getByTestId('companion-row')).toHaveCount(2)
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  const sword = shop.getByRole('button', { name: '選擇生鏽短劍', exact:true })
  await sword.dblclick()
  await expect(shop.getByTestId('shop-bonuses')).toBeInViewport()
  await expect(shop.getByTestId('shop-gold')).toHaveText('100')
  await shop.getByRole('button', { name: '購買生鏽短劍' }).click()
  await expect(shop.getByTestId('shop-gold')).toHaveText('55')
  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  const hint = shop.getByText('雙擊賣 1 件')
  await expect(hint).toBeInViewport({ ratio:1 })
  // 深色標題列要沿用標題的亮字，不能套到下方紙面上的深色內文。
  await expect(hint).toHaveCSS('color', await shop.locator('header').evaluate(node => getComputedStyle(node).color))
  const list = shop.getByRole('group', { name: '背包' })
  await sword.scrollIntoViewIfNeeded()
  expect(await list.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
  await sword.dblclick({delay:70})
  await expect(shop.getByTestId('shop-gold')).toHaveText('61')
  const shell = shop.getByRole('button', { name: '選擇灰燼甲殼' })
  await shell.press('Enter')
  await expect(shell).toHaveAttribute('aria-pressed','true')
  await shell.press('Enter')
  await expect(shell).toHaveAttribute('aria-pressed','false')
  await expect(shop.getByTestId('shop-gold')).toHaveText('61')
  const dust = shop.getByRole('button', {name:'選擇飛蛾鱗粉'})
  await dust.click()
  await shell.click()
  await shop.getByRole('spinbutton',{name:'灰燼甲殼 數量'}).fill('4')
  await list.evaluate(el => { el.scrollTop = el.scrollHeight })
  await dust.click()
  await expect(dust).toHaveAttribute('aria-pressed','false')
  await shell.dblclick({delay:70})
  await expect(shop.getByTestId('shop-gold')).toHaveText('62')
  await expect(shop.getByRole('spinbutton',{name:'灰燼甲殼 數量'})).toHaveValue('3')
})

test('強化裝備先確認，取消保留勾選，追蹤配方保留的材料不能快賣', async ({ page }) => {
  await loadSave(page, wardenSave({
    resumeEffects: { trackedRecipeId: 'carapace-vest', buffs: [], cooldowns: [] },
    inventory: { ...noGear, gold: 20, pack: [
      { itemId: 'rusty-sword', enhancement: 6, quantity: 1 },
      { itemId: 'ash-shell', quantity: 5 },
    ] },
  }))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  const shell = shop.getByRole('button', { name: /選擇灰燼甲殼/ })
  const sword = shop.getByRole('button', { name: '選擇+6 生鏽短劍' })
  await shell.dblclick()
  await expect(shell).toBeDisabled()
  await shell.dblclick({force:true})
  await sword.press('Space')
  await sword.dblclick()
  const prompt = page.getByRole('dialog', { name:'確認賣出' })
  await expect(prompt).toContainText('+6 生鏽短劍 ×1')
  const oldConfirm = await prompt.getByRole('button', {name:'確認賣出'}).elementHandle()
  await prompt.getByRole('button', {name:'取消'}).click()
  await oldConfirm.evaluate(button => (button as HTMLButtonElement).click())
  await expect(sword).toHaveAttribute('aria-pressed','true')
  await expect(shop.getByTestId('shop-gold')).toHaveText('21')
  await sword.dblclick()
  await prompt.getByRole('button', {name:'確認賣出'}).click()
  await expect(shop.getByTestId('shop-gold')).toHaveText('27')
  expect((await snapshotOf(page)).inventory.pack).toMatchObject([{item:{id:'ash-shell'},quantity:4}])
})

test('只勾選篩選出的雜物，賣單保留隱藏項目且只賣多餘材料', async ({page}) => {
  await page.setViewportSize({width:960,height:540})
  await loadSave(page, wardenSave({
    resumeEffects: {trackedRecipeId:'carapace-vest', buffs:[], cooldowns:[]},
    inventory: { ...noGear, gold:20, pack:[
      {itemId:'rusty-sword', quantity:1},
      {itemId:'moth-dust', quantity:2},
      {itemId:'ash-shell', quantity:6},
    ] },
  }))
  await clickNpc(page,'merchant')
  const shop = page.getByRole('dialog',{name:'商店'})
  const sell = shop.getByRole('button',{name:'賣出',exact:true})
  await sell.click()
  const sword = shop.getByRole('group',{name:'生鏽短劍 賣出數量',exact:true})
    .getByRole('button',{name:'選擇生鏽短劍'})
  await sword.click()
  const filter = shop.getByRole('combobox',{name:'賣出分類'})
  const search = shop.getByRole('searchbox',{name:'搜尋背包'})
  await filter.selectOption({label:'雜物'})
  await expect(sword).toBeHidden()
  await search.fill('甲殼')
  await expect(search).toBeFocused()
  await expect(shop.getByTestId('sell-item').filter({visible:true})).toHaveCount(1)
  await shop.getByRole('button',{name:'全選篩選出的可售雜物'}).click()
  await expect(shop.getByRole('spinbutton')).toHaveValue('2')
  const reveal = shop.getByRole('button',{name:'顯示隱藏的 1 種已選道具'})
  await expect(reveal).toHaveText('顯示另 1 種')
  await reveal.click()
  await expect(sword).toBeFocused()
  await search.fill('甲殼')
  await shop.getByRole('button',{name:'調整生鏽短劍'}).click()
  await expect(sword).toBeFocused()
  await expect(search).toHaveValue('')
  await search.fill('甲殼')
  await shop.getByRole('button',{name:'賣出所選道具'}).click()
  await expect(shop.getByTestId('shop-gold')).toHaveText('28')
  expect((await snapshotOf(page)).inventory.pack).toMatchObject([
    {item:{id:'moth-dust'},quantity:2}, {item:{id:'ash-shell'},quantity:4},
  ])
  await shop.getByRole('button',{name:'購買',exact:true}).click()
  await sell.click()
  await expect(search).toHaveValue('甲殼')
})

test('切回賣出時保留搜尋、分類與清單捲動位置', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 })
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 20, pack: [
    { itemId: 'ash-shell', quantity: 3 },
    ...Array.from({ length: 9 }, (_, i) => ({ itemId: 'rusty-sword', enhancement: i + 1, quantity: 1 })),
  ] } }))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  const sell = shop.getByRole('button', { name: '賣出', exact: true })
  await sell.click()
  const search = shop.getByRole('searchbox', { name: '搜尋背包' })
  const filter = shop.getByRole('combobox', { name: '賣出分類' })
  const list = shop.getByRole('group', { name: '背包' })
  await filter.selectOption({ label: '可售' })
  await search.fill('短劍')
  await shop.getByRole('button', { name: '選擇+9 生鏽短劍' }).scrollIntoViewIfNeeded()
  const top = await list.evaluate(node => node.scrollTop)
  expect(top).toBeGreaterThan(0)
  await shop.getByRole('button', { name: '購買', exact: true }).click()
  await sell.click()
  await expect(search).toHaveValue('短劍')
  await expect(filter).toHaveValue('可售')
  await expect(list).toHaveJSProperty('scrollTop', top)
  await expect(shop.getByRole('button', { name: '選擇灰燼甲殼' })).toBeHidden()
})

test('強化快賣確認期間限時道具到期，確認仍只賣該件，接近金幣上限可再賣一件', async ({page}) => {
  await loadSave(page, wardenSave({inventory: {...noGear, gold:1_999_999_993, pack:[
    {itemId:'rusty-sword', enhancement:6, quantity:1},
    {itemId:'ash-shell', quantity:2},
    {itemId:'ember-waymark', remainingMs:10_000, quantity:1},
  ]}}))
  await clickNpc(page,'merchant')
  const shop = page.getByRole('dialog',{name:'商店'})
  await shop.getByRole('button',{name:'賣出',exact:true}).click()
  await shop.getByRole('button',{name:'選擇+6 生鏽短劍'}).dblclick()
  const confirm = page.getByRole('button',{name:'確認賣出'})
  await expect(confirm).toBeVisible()
  const charm = shop.getByText(/引路燼符/)
  await expect(charm).toBeVisible()
  await expect(charm).toHaveCount(0,{timeout:30_000})
  await confirm.click()
  await expect(shop.getByTestId('shop-gold')).toHaveText('1999999999')
  const shell = shop.getByRole('button',{name:'選擇灰燼甲殼'})
  await shell.click()
  await shop.getByRole('spinbutton').fill('2')
  await expect(shop.getByRole('button',{name:'賣出灰燼甲殼'})).toBeDisabled()
  await shell.dblclick()
  await expect(shop.getByTestId('shop-gold')).toHaveText('2000000000')
  expect((await snapshotOf(page)).inventory.pack).toMatchObject([{item:{id:'ash-shell'},quantity:1}])
})

test('各列可直接加減且位置固定，數量控制不會快賣，雙擊名稱只賣該列', async ({page}) => {
  await page.setViewportSize({width:960,height:540})
  await loadSave(page,wardenSave({inventory:{...noGear,gold:20,pack:[
    {itemId:'ash-shell',quantity:5},
    {itemId:'moth-dust',quantity:4},
    {itemId:'rusty-sword',quantity:1},
  ]}}))
  await clickNpc(page,'merchant')
  const shop = page.getByRole('dialog',{name:'商店'})
  await shop.getByRole('button',{name:'賣出',exact:true}).click()
  const dust = shop.getByRole('group',{name:'飛蛾鱗粉 賣出數量'})
  const sword = shop.getByRole('group',{name:'生鏽短劍 賣出數量',exact:true})
    .getByRole('button',{name:'選擇生鏽短劍'})
  await expect(dust.getByRole('spinbutton')).toHaveValue('0')
  await expect(sword).toBeVisible()
  const before = await sword.boundingBox()
  expect(before).not.toBeNull()
  await shop.getByRole('button',{name:'選擇灰燼甲殼'}).click()
  const shells = shop.getByRole('spinbutton',{name:'灰燼甲殼 數量'})
  await shells.fill('3')
  await dust.getByRole('button',{name:'增加數量'}).dblclick({delay:50})
  await expect(dust.getByRole('spinbutton')).toHaveValue('2')
  await expect(shells).toHaveValue('3')
  expect(await sword.boundingBox()).toEqual(before)
  await dust.getByRole('button',{name:'減少數量'}).dblclick()
  await expect(dust.getByRole('spinbutton')).toHaveValue('0')
  expect(await sword.boundingBox()).toEqual(before)
  expect((await snapshotOf(page)).inventory.gold).toBe(20)
  await dust.getByRole('button',{name:'選擇飛蛾鱗粉'}).dblclick()
  await expect(shop.getByTestId('shop-gold')).toHaveText('22')
  await expect(shells).toHaveValue('3')
  expect((await snapshotOf(page)).inventory.pack[1].quantity).toBe(3)
})

test('未勾選也能在零直接輸入，清零後可續打，無效數量不能結帳', async ({page}) => {
  await loadSave(page,wardenSave({inventory:{...noGear,gold:20,pack:[
    {itemId:'ash-shell',quantity:104},
    {itemId:'moth-dust',quantity:4},
  ]}, resumeEffects:{trackedRecipeId:'carapace-vest',buffs:[],cooldowns:[]}}))
  await clickNpc(page,'merchant')
  const shop = page.getByRole('dialog',{name:'商店'})
  await shop.getByRole('button',{name:'賣出',exact:true}).click()
  const shell = shop.getByRole('button',{name:/選擇灰燼甲殼/})
  const count = shop.getByRole('spinbutton',{name:'灰燼甲殼 數量'})
  await expect(count).toHaveValue('0')
  await count.click()
  await expect(shell).toHaveAttribute('aria-pressed','false')
  await page.keyboard.type('100')
  await expect(count).toHaveValue('100')
  await expect(shop.getByText('已選 1 種／100 件')).toBeVisible()
  await count.fill('0')
  await expect(shell).toHaveAttribute('aria-pressed','false')
  await expect(count).toBeFocused()
  await page.keyboard.type('12')
  await expect(count).toHaveValue('12')
  const sell = shop.getByRole('button',{name:'賣出灰燼甲殼'})
  for (const value of ['', '-1', '1.5', '1e2', '101']) {
    await count.fill(value)
    await expect(sell).toBeDisabled()
  }
  const row = shop.getByRole('group',{name:'灰燼甲殼 賣出數量'})
  await count.fill('')
  await row.getByRole('button',{name:'增加數量'}).click()
  await expect(count).toHaveValue('1')
  await expect(shop.getByText('賣得 1 金幣')).toBeVisible()
  await count.fill('1.5')
  await row.getByRole('button',{name:'減少數量'}).click()
  await expect(count).toHaveValue('0')
  await expect(shop.getByText('尚未勾選道具')).toBeVisible()
  await count.fill('100')
  await count.evaluate(input => input.dispatchEvent(new InputEvent('input',{isComposing:true})))
  await expect(sell).toBeDisabled()
  await count.dispatchEvent('compositionend')
  await expect(sell).toBeEnabled()
  await count.dblclick()
  await page.mouse.wheel(0,100)
  await expect(count).toHaveValue('100')
  await expect(shop.getByTestId('shop-gold')).toHaveText('20')
  await sell.click()
  await expect(shop.getByTestId('shop-gold')).toHaveText('120')
  expect((await snapshotOf(page)).inventory.pack[0].quantity).toBe(4)
})

test('取消數量後遲到的組字事件不會把原道具加回賣單，其他道具照原數量成交', async ({ page }) => {
  await loadSave(page, wardenSave({ inventory: { ...noGear, gold: 20, pack: [
    { itemId: 'ash-shell', quantity: 9 }, { itemId: 'moth-dust', quantity: 5 },
  ] } }))
  await clickNpc(page, 'merchant')
  const shop = page.getByRole('dialog', { name: '商店' })
  await shop.getByRole('button', { name: '賣出', exact: true }).click()
  const dust = shop.getByRole('spinbutton', { name: '飛蛾鱗粉 數量' })
  const shell = shop.getByRole('spinbutton', { name: '灰燼甲殼 數量' })
  await dust.fill('3')
  await shell.fill('7')
  await expect(shop.getByText('已選 2 種／10 件')).toBeVisible()
  const outgoing = await shell.elementHandle()
  await shop.getByRole('button', { name: '選擇灰燼甲殼' }).click()
  await outgoing.evaluate(input => {
    if (input.isConnected) throw new Error('舊數量欄仍在畫面上')
    input.dispatchEvent(new Event('compositionend'))
  })
  await expect(shell).toHaveValue('0')
  await expect(dust).toHaveValue('3')
  await shop.getByRole('button', { name: '賣出飛蛾鱗粉' }).click()
  expect((await snapshotOf(page)).inventory).toMatchObject({ gold: 26, pack: [
    { item: { id: 'ash-shell' }, quantity: 9 }, { item: { id: 'moth-dust' }, quantity: 2 },
  ] })
})
