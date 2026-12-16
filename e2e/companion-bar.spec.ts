import { expect, test, type Page } from '@playwright/test'
import { clickNpc, clickTile, loadSave, noGear, snapshotOf, wardenSave } from './support'

const hearthBlade = { kind: 'merc-hearth-blade', power: 1, hp: 105, remainingMs: 30 * 60_000 }

/** 站在野外入口、帶一名爐邊刀手傭兵的 5 級守爐衛。 */
const fieldSave = wardenSave({
  character: { name: '阿水', classId: 'warden', level: 5, highestLevel: 5, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 110, mp: 34, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: { mapId: 'field', x: 11, y: 1 },
  companions: [hearthBlade],
})

/** 24 級執燈者，三個名額：燈靈、燈火庇護、護燼放在快捷欄第 1 到 3 格（數字鍵 1、2、3）。 */
const lampSave = wardenSave({
  character: { name: '燈燈', classId: 'lampbearer', level: 24, highestLevel: 24, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 120, mp: 150, attributes: { str: 7, dex: 6, con: 8, int: 9, spi: 10 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  learnedSkills: ['lamp-ward', 'lamp-mend', 'lamp-wisp', 'ember-aegis'],
  hotbar: [{ kind: 'skill', skillId: 'lamp-wisp' }, { kind: 'skill', skillId: 'lamp-ward' }, { kind: 'skill', skillId: 'ember-aegis' }, ...Array.from({ length: 13 }, () => null)],
  companions: [hearthBlade],
})

const bar = (page: Page) => page.getByTestId('companion-bar')
const rowOf = (page: Page, name: string) => page.getByTestId('companion-row').filter({ hasText: name })

/** 先在野外確認有怪可點，回傳離玩家最近的怪物。 */
async function nearestMonster(page: Page) {
  const { player, monsters } = await snapshotOf(page)
  const distance = (monster: { x: number; y: number }) => Math.hypot(monster.x - player.x, monster.y - player.y)
  const nearest = [...monsters].sort((a, b) => distance(a) - distance(b))[0]
  if (!nearest) throw new Error('場上沒有怪物')
  return nearest
}

test.describe('同伴列', () => {
  test('沒有同伴時整個不顯示；在招募官雇用傭兵後出現，標頭顯示名額、列上有名稱、HP 條與剩餘分鐘', async ({ page }) => {
    await loadSave(page, wardenSave({ character: { ...wardenSave().character, level: 5, highestLevel: 5 }, inventory: { gold: 4600, pack: [], ...noGear } }))
    await expect(bar(page)).toHaveCount(0)

    await clickNpc(page, 'recruiter')
    await page.getByRole('dialog', { name: '招募官' }).getByRole('button', { name: '雇用爐邊刀手' }).click()

    await expect(bar(page)).toBeVisible()
    await expect(page.getByTestId('companion-slots')).toHaveText('名額 1 / 1')
    const row = rowOf(page, '爐邊刀手')
    await expect(row.getByTestId('companion-hp')).toHaveText('105 / 105')
    await expect(row.getByTestId('companion-minutes')).toHaveText('剩 30 分鐘')
    await expect(page.getByTestId('companion-all')).toHaveCount(0)
    for (const name of ['跟隨', '攻擊', '待命', '解散']) await expect(row.getByRole('button', { name: `${name}爐邊刀手` })).toBeVisible()
  })

  test('跟隨與待命：按鈕經核心指令切換同伴模式，按下的那個標示為按下', async ({ page }) => {
    await loadSave(page, fieldSave)
    const row = rowOf(page, '爐邊刀手')
    await expect(row.getByRole('button', { name: '跟隨爐邊刀手' })).toHaveAttribute('aria-pressed', 'true')

    await row.getByRole('button', { name: '待命爐邊刀手' }).click()
    await expect.poll(async () => (await snapshotOf(page)).companions[0]?.mode).toBe('hold')
    await expect(row.getByRole('button', { name: '待命爐邊刀手' })).toHaveAttribute('aria-pressed', 'true')
    await expect(row.getByRole('button', { name: '跟隨爐邊刀手' })).toHaveAttribute('aria-pressed', 'false')

    await row.getByRole('button', { name: '跟隨爐邊刀手' }).click()
    await expect.poll(async () => (await snapshotOf(page)).companions[0]?.mode).toBe('follow')
  })

  test('攻擊沒有鎖定目標時進入點選模式：游標變準星、Esc 取消；點怪物就下令，這一下不會讓玩家也去攻擊', async ({ page }) => {
    await loadSave(page, fieldSave)
    const row = rowOf(page, '爐邊刀手')
    const monster = await nearestMonster(page)
    expect((await snapshotOf(page)).player.target).toBeNull()

    await row.getByRole('button', { name: '攻擊爐邊刀手' }).click()
    await expect(page.getByTestId('companion-message')).toHaveText('點選要攻擊的怪物（Esc 取消）')
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('canvas')!).cursor)).toBe('crosshair')
    expect((await snapshotOf(page)).companions[0]?.mode).toBe('follow')

    await page.keyboard.press('Escape')
    await expect(page.getByTestId('companion-message')).toHaveText('')
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('canvas')!).cursor)).not.toBe('crosshair')

    await row.getByRole('button', { name: '攻擊爐邊刀手' }).click()
    await clickTile(page, monster)
    const after = await snapshotOf(page)
    expect(after.companions[0]).toMatchObject({ mode: 'attack', target: monster.id })
    expect(after.player.target).toBeNull()
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('canvas')!).cursor)).not.toBe('crosshair')
  })

  test('從「全部」列下令攻擊，傭兵和燈靈都鎖定點選的怪物，玩家維持未鎖定', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await loadSave(page, { ...lampSave, player: fieldSave.player })
    await page.keyboard.press('Digit1')
    await expect(rowOf(page, '燈靈')).toBeVisible()
    const clippedHeight = () => bar(page).evaluate(panel =>
      Math.max(...Array.from(panel.children, child => child.scrollHeight - child.clientHeight), panel.scrollHeight - panel.clientHeight),
    )
    expect(await clippedHeight(), '兩名同伴的指令都不需捲動').toBe(0)
    const monster = await nearestMonster(page)

    await page.getByTestId('companion-all').getByRole('button', { name: '攻擊全部' }).click()
    await expect(page.getByTestId('companion-message')).toHaveText('點選要攻擊的怪物（Esc 取消）')
    expect(await clippedHeight(), '點選提示與全部指令都不需捲動').toBe(0)
    await clickTile(page, monster)

    const after = await snapshotOf(page)
    expect(after.companions).toMatchObject([
      { mode: 'attack', target: monster.id },
      { mode: 'attack', target: monster.id },
    ])
    expect(after.player.target).toBeNull()
  })

  test('長隊伍可以捲到最後一名同伴，從全部或最後一列下令都看得到點選提示', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await loadSave(page, wardenSave({
      character: { ...wardenSave().character, classId: 'flamespeaker', level: 26, highestLevel: 26, mp: 100, attributes: { str: 5, dex: 9, con: 8, int: 17, spi: 17 } },
      learnedSkills: ['firebolt', 'mend', 'call-ash-thralls'],
      hotbar: [{ kind: 'skill', skillId: 'call-ash-thralls' }, ...Array.from({ length: 15 }, () => null)],
    }))
    await page.keyboard.press('Digit1')
    const rows = page.getByTestId('companion-row')
    await expect(rows).toHaveCount(3)
    const panel = (await bar(page).boundingBox())!
    const last = rows.last().getByRole('button', { name: /攻擊/ })
    const lastBox = (await last.boundingBox())!
    expect(lastBox.y + lastBox.height).toBeGreaterThan(panel.y + panel.height)
    for (const button of [page.getByRole('button', { name: '攻擊全部' }), last]) {
      await button.click()
      const hint = page.getByTestId('companion-message')
      await expect(hint).toHaveText('點選要攻擊的怪物（Esc 取消）')
      const box = (await hint.boundingBox())!
      expect(box.y + box.height).toBeLessThanOrEqual(panel.y + panel.height)
      await page.keyboard.press('Escape')
    }
  })

  test('玩家已鎖定怪物時，攻擊直接下令，不進點選模式', async ({ page }) => {
    await loadSave(page, fieldSave)
    const monster = await nearestMonster(page)
    await clickTile(page, monster)
    await expect.poll(async () => (await snapshotOf(page)).player.target).toBe(monster.id)

    await rowOf(page, '爐邊刀手').getByRole('button', { name: '攻擊爐邊刀手' }).click()

    const after = await page.evaluate(() => window.__ember!.snapshot())
    expect(after.companions[0]).toMatchObject({ mode: 'attack', target: monster.id })
    expect(await page.evaluate(() => document.body.classList.contains('picking-companion-target'))).toBe(false)
  })

  test('解散要確認：Esc 與取消都不解散，確認後同伴離開、同伴列消失', async ({ page }) => {
    await loadSave(page, fieldSave)
    const dismiss = rowOf(page, '爐邊刀手').getByRole('button', { name: '解散爐邊刀手' })
    const confirm = page.getByRole('dialog', { name: '確認解散爐邊刀手' })

    await dismiss.click()
    await expect(confirm).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(confirm).toHaveCount(0)
    expect((await snapshotOf(page)).companions).toHaveLength(1)

    await dismiss.click()
    await confirm.getByRole('button', { name: '取消' }).click()
    await expect(confirm).toHaveCount(0)
    expect((await snapshotOf(page)).companions).toHaveLength(1)

    await dismiss.click()
    await confirm.getByRole('button', { name: '確認解散爐邊刀手' }).click()
    await expect.poll(async () => (await snapshotOf(page)).companions).toHaveLength(0)
    await expect(bar(page)).toHaveCount(0)
  })

  test('兩個以上同伴多一列「全部」，名額即時更新；對全部下令、解散全部要確認；增益與護盾圖示顯示在血條旁', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await loadSave(page, lampSave)
    await expect(page.getByTestId('companion-slots')).toHaveText('名額 1 / 3')
    await expect(page.getByTestId('companion-all')).toHaveCount(0)

    await page.keyboard.press('Digit1')
    await expect(rowOf(page, '燈靈')).toBeVisible()
    await expect(page.getByTestId('companion-slots')).toHaveText('名額 2 / 3')
    const all = page.getByTestId('companion-all')
    await expect(all).toBeVisible()

    await all.getByRole('button', { name: '待命全部' }).click()
    await expect.poll(async () => (await snapshotOf(page)).companions.map(companion => companion.mode)).toEqual(['hold', 'hold'])
    await all.getByRole('button', { name: '跟隨全部' }).click()
    await expect.poll(async () => (await snapshotOf(page)).companions.map(companion => companion.mode)).toEqual(['follow', 'follow'])

    await page.keyboard.press('Digit2')
    await expect(rowOf(page, '燈靈').getByTestId('companion-buff')).toHaveText('燈火庇護')
    await page.keyboard.press('Digit3')
    await expect.poll(async () => (await snapshotOf(page)).companions.some(companion => companion.shield > 0)).toBe(true)
    await expect(page.getByTestId('companion-shield').first()).toHaveText(/^護盾 [1-9]\d*$/)

    await page.keyboard.press('KeyK')
    const skills = page.getByRole('dialog', { name: '技能' })
    await expect(skills).toBeVisible()
    const panel = (await bar(page).boundingBox())!
    expect((await skills.boundingBox())!.y).toBeGreaterThanOrEqual(panel.y + panel.height)
    await page.keyboard.press('KeyK')

    await all.getByRole('button', { name: '解散全部' }).click()
    const confirm = page.getByRole('dialog', { name: '確認解散全部' })
    await expect(confirm).toBeVisible()
    await confirm.getByRole('button', { name: '確認解散全部' }).click()
    await expect.poll(async () => (await snapshotOf(page)).companions).toHaveLength(0)
    await expect(bar(page)).toHaveCount(0)
  })
})

test.describe('左右槽位', () => {
  test('左槽視窗不蓋同伴列：同伴列把高度寫進 CSS 變數，技能視窗的上緣在它下面；沒有同伴時視窗回到畫布上緣', async ({ page }) => {
    await loadSave(page, lampSave)
    const barBox = async () => (await bar(page).boundingBox())!
    const variable = () => page.evaluate(() => document.getElementById('overlay')!.style.getPropertyValue('--companion-bar-height'))
    expect(parseFloat(await variable())).toBeGreaterThan((await barBox()).height)

    await page.keyboard.press('KeyK')
    const skills = page.getByRole('dialog', { name: '技能' })
    await expect(skills).toBeVisible()
    const skillBox = (await skills.boundingBox())!
    const { y, height } = await barBox()
    expect(skillBox.y).toBeGreaterThanOrEqual(y + height)
    expect(skillBox.x).toBeGreaterThanOrEqual((await barBox()).x)

    await page.keyboard.press('KeyK')
    await page.getByTestId('companion-row').getByRole('button', { name: '解散爐邊刀手' }).click()
    await page.getByRole('dialog', { name: '確認解散爐邊刀手' }).getByRole('button', { name: '確認解散爐邊刀手' }).click()
    await expect(bar(page)).toHaveCount(0)
    await expect.poll(variable).toBe('0px')
    await page.keyboard.press('KeyK')
    const top = (await skills.boundingBox())!.y
    const canvas = (await page.locator('canvas').boundingBox())!
    expect(top).toBe(canvas.y + 16)
  })

  test('左槽一次一個、右槽一次一個：同槽開新的取代舊的，左右各一個可並存', async ({ page }) => {
    await loadSave(page, lampSave)
    const dialog = (name: string) => page.getByRole('dialog', { name, exact: true })

    await page.keyboard.press('KeyC')
    await expect(dialog('角色資訊')).toBeVisible()
    await page.keyboard.press('KeyI')
    await expect(dialog('背包')).toBeVisible()
    await expect(dialog('角色資訊')).toHaveCount(0)

    await page.keyboard.press('KeyK')
    await expect(dialog('技能')).toBeVisible()
    await expect(dialog('背包')).toBeVisible()
    await page.keyboard.press('KeyJ')
    await expect(dialog('任務紀錄')).toBeVisible()
    await expect(dialog('技能')).toHaveCount(0)
    await page.keyboard.press('KeyO')
    await expect(dialog('選項')).toBeVisible()
    await expect(dialog('任務紀錄')).toHaveCount(0)
    await expect(dialog('背包')).toBeVisible()

    await clickNpc(page, 'recruiter')
    await expect(dialog('招募官')).toBeVisible()
    await expect(dialog('選項')).toHaveCount(0)
    const barBox = (await bar(page).boundingBox())!
    expect((await dialog('招募官').boundingBox())!.y).toBeGreaterThanOrEqual(barBox.y + barBox.height)
    await page.keyboard.press('KeyC')
    await expect(dialog('角色資訊')).toBeVisible()
    await expect(dialog('背包')).toHaveCount(0)
    await expect(dialog('招募官')).toBeVisible()
  })

  test('視窗高度上限是畫布的世界區高度：內容多時視窗留在畫布內、底部面板不被蓋住，改用捲動', async ({ page }) => {
    await page.setViewportSize({ width: 960, height: 540 })
    await loadSave(page, lampSave)
    await page.keyboard.press('KeyK')
    const skills = page.getByRole('dialog', { name: '技能' })
    await expect(skills).toBeVisible()
    const canvas = (await page.locator('canvas').boundingBox())!
    const box = (await skills.boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(canvas.y)
    expect(box.y + box.height).toBeLessThanOrEqual(canvas.y + 540 - 96)
    expect(await skills.evaluate(node => node.scrollHeight > node.clientHeight)).toBe(true)
  })
})
