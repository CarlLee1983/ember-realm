import { expect, test } from '@playwright/test'
import { addPoints, createCharacter, enterTown, expectPlayerStaysStill, openGame, reachPoints, submitName } from './support'

test.describe('建角畫面', () => {
  test.beforeEach(async ({ page }) => {
    await openGame(page)
  })

  test('第一次開啟先顯示建角畫面第一步，只有名稱欄；名稱空白或超過 12 個字元時不能往下並顯示原因', async ({ page }) => {
    await expect(page.getByRole('dialog', { name: '建立角色' })).toBeVisible()
    expect(await page.evaluate(() => window.__ember!.snapshot().character)).toBeNull()
    await expect(page.getByLabel('名稱')).toBeVisible()
    await expect(page.getByTestId('remaining')).toHaveCount(0)
    await expect(page.getByRole('button', { name: '上一步' })).toBeHidden()
    await expect(page.getByRole('button', { name: '下一步' })).toBeDisabled()

    await page.getByLabel('名稱').fill('   ')
    await expect(page.getByRole('button', { name: '下一步' })).toBeDisabled()
    await page.getByLabel('名稱').fill('一二三四五六七八九十甲乙丙')
    await expect(page.getByRole('button', { name: '下一步' })).toBeDisabled()
    await expect(page.getByRole('status')).toContainText('名稱需為 1 到 12 個字元')

    await page.getByLabel('名稱').fill('一二三四五六七八九十甲乙')
    await expect(page.getByRole('button', { name: '下一步' })).toBeEnabled()
  })

  test('第二步列出六個職業（名稱加定位），詳情隨選擇更新：基礎屬性、HP／MP 成長、可用武器與防具、起手技能、簡介與標籤', async ({ page }) => {
    await submitName(page, '艾倫')

    await expect(page.getByRole('heading', { name: '建立角色：選職業' })).toBeVisible()
    await expect(page.locator('[data-testid^="class-"].class-choice')).toHaveText(['守爐衛重裝近戰', '獵燼者遠程射手', '焰語者法術與控場', '煙行者隱身突襲', '刃舞者連擊近戰', '執燈者領袖輔助'])
    await expect(page.getByTestId('class-warden')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('class-detail')).toContainText('力量 10　敏捷 8　體質 10　智力 6　精神 6')
    await expect(page.getByTestId('class-detail')).toContainText('可用武器單手刃、雙手刃、鈍器')
    await expect(page.getByTestId('class-detail')).toContainText('起手技能烈焰重擊、灰燼護體')
    await expect(page.getByTestId('class-tags')).toHaveText('近戰　減傷　反擊')

    await page.getByTestId('class-flamespeaker').click()

    await expect(page.getByTestId('class-flamespeaker')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('class-warden')).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByTestId('class-detail')).toContainText('力量 5　敏捷 7　體質 6　智力 11　精神 11')
    await expect(page.getByTestId('class-detail')).toContainText('HP 成長低')
    await expect(page.getByTestId('class-detail')).toContainText('MP 成長高')
    await expect(page.getByTestId('class-detail')).toContainText('可用武器法杖、單手刃')
    await expect(page.getByTestId('class-detail')).toContainText('可穿防具輕')
    await expect(page.getByTestId('class-detail')).toContainText('起手技能火矢、癒光')
    await expect(page.getByTestId('class-tags')).toHaveText('法術　範圍　控場')
  })

  test('第三步依職業顯示基礎屬性與點數：點數沒分完時不能確認並顯示原因；可以回上一步改職業，名稱保留、點數重來', async ({ page }) => {
    await reachPoints(page, 'warden')
    await expect(page.getByRole('heading', { name: '建立守爐衛：分配屬性' })).toBeVisible()
    await expect(page.getByTestId('remaining')).toHaveText('12')

    await addPoints(page, '力量', 5)

    await expect(page.getByTestId('remaining')).toHaveText('7')
    await expect(page.getByRole('button', { name: '確認' })).toBeDisabled()
    await expect(page.getByRole('status')).toContainText('全部分配完才能確認')

    await page.getByRole('button', { name: '上一步' }).click()
    await page.getByTestId('class-flamespeaker').click()
    await page.getByRole('button', { name: '下一步' }).click()

    await expect(page.getByRole('heading', { name: '建立焰語者：分配屬性' })).toBeVisible()
    await expect(page.getByTestId('remaining')).toHaveText('16')
    await expect(page.getByTestId('attribute-int')).toHaveText('11')
    await expect(page.getByTestId('attribute-str')).toHaveText('5')

    await page.getByRole('button', { name: '上一步' }).click()
    await page.getByRole('button', { name: '上一步' }).click()
    await expect(page.getByLabel('名稱')).toHaveValue('艾倫')
  })

  test('回到上一步改了名稱再往下，確認時用最後的名稱；點數保留給同一個職業', async ({ page }) => {
    await reachPoints(page, 'warden', '甲')
    await addPoints(page, '力量', 3)

    await page.getByRole('button', { name: '上一步' }).click()
    await page.getByRole('button', { name: '下一步' }).click()

    await expect(page.getByTestId('remaining')).toHaveText('9')
    await expect(page.getByTestId('attribute-str')).toHaveText('13')
  })

  test('五項屬性都能分配，預覽隨配點更新，力量最多加到 18、其他屬性到 16（守爐衛的建角上限）', async ({ page }) => {
    await reachPoints(page)
    await expect(page.getByTestId('attribute-str')).toHaveText('10')
    await expect(page.getByTestId('attribute-dex')).toHaveText('8')
    await expect(page.getByTestId('attribute-con')).toHaveText('10')
    await expect(page.getByTestId('attribute-int')).toHaveText('6')
    await expect(page.getByTestId('attribute-spi')).toHaveText('6')
    await expect(page.getByTestId('stat-meleeDamage')).toHaveText('14')
    await expect(page.getByTestId('stat-hpMax')).toHaveText('110')

    await addPoints(page, '力量', 8)

    await expect(page.getByTestId('attribute-str')).toHaveText('18')
    await expect(page.getByTestId('stat-meleeDamage')).toHaveText('17')
    await expect(page.getByTestId('remaining')).toHaveText('4')
    await expect(page.getByRole('button', { name: '增加力量' })).toBeDisabled()
    await expect(page.getByRole('button', { name: '增加敏捷' })).toBeEnabled()

    await addPoints(page, '精神', 4)

    await expect(page.getByTestId('attribute-spi')).toHaveText('10')
    await expect(page.getByTestId('remaining')).toHaveText('0')
    await expect(page.getByRole('button', { name: '增加精神' })).toBeDisabled()
  })

  test('焰語者的智力與精神建角上限是 20，其他屬性是 16', async ({ page }) => {
    await reachPoints(page, 'flamespeaker')

    await addPoints(page, '智力', 9)

    await expect(page.getByTestId('attribute-int')).toHaveText('20')
    await expect(page.getByRole('button', { name: '增加智力' })).toBeDisabled()
    await expect(page.getByTestId('remaining')).toHaveText('7')
  })

  test('敏捷、體質、智力、精神的預覽：衍生數值列出十八項', async ({ page }) => {
    await reachPoints(page)
    await expect(page.locator('[data-testid^="stat-"]')).toHaveCount(18)

    await addPoints(page, '敏捷', 8)

    await expect(page.getByTestId('attribute-dex')).toHaveText('16')
    await expect(page.getByTestId('stat-rangedDamage')).toHaveText('12')
    await expect(page.getByTestId('stat-dodge')).toHaveText('13')
    await expect(page.getByRole('button', { name: '增加敏捷' })).toBeDisabled()
  })

  test('每項屬性標出距下一個門檻還差幾點，到最後一個門檻前都有提示', async ({ page }) => {
    await reachPoints(page)
    await expect(page.getByTestId('threshold-str')).toHaveText('再 2 點：負重上限')
    await expect(page.getByTestId('threshold-dex')).toHaveText('再 4 點：迴避')
    await expect(page.getByTestId('threshold-con')).toHaveText('再 2 點：防禦、HP 回復')
    await expect(page.getByTestId('threshold-int')).toHaveText('再 6 點：魔法傷害')
    await expect(page.getByTestId('threshold-spi')).toHaveText('再 6 點：MP 回復、魔法抗性')

    await addPoints(page, '力量', 2)

    await expect(page.getByTestId('threshold-str')).toHaveText('再 2 點：近戰傷害、近戰命中、負重上限')
  })

  test('建角畫面蓋住畫布：點擊座標最上層的元素是覆蓋層，不是畫布', async ({ page }) => {
    const box = (await page.locator('#game canvas').boundingBox())!
    const at = { x: box.x + box.width * 0.7, y: box.y + box.height * 0.3 }

    const coveredByOverlay = await page.evaluate(
      ({ x, y }) => Boolean(document.elementFromPoint(x, y)?.closest('#overlay')),
      at,
    )

    expect(coveredByOverlay).toBe(true)
  })

  test('預覽與確認後核心的數值一致，名稱去掉前後空白，之後可以走動', async ({ page }) => {
    await reachPoints(page, 'warden', '  艾倫  ')
    await addPoints(page, '力量', 4)
    await addPoints(page, '敏捷', 2)
    await addPoints(page, '體質', 2)
    await addPoints(page, '智力', 2)
    await addPoints(page, '精神', 2)
    await expect(page.getByTestId('stat-meleeDamage')).toHaveText('15')
    await expect(page.getByTestId('stat-meleeHit')).toHaveText('21')
    await expect(page.getByTestId('stat-dodge')).toHaveText('10')
    await expect(page.getByTestId('stat-defense')).toHaveText('6')
    await expect(page.getByTestId('stat-hpMax')).toHaveText('110')
    await expect(page.getByTestId('stat-mpMax')).toHaveText('34')

    await page.getByRole('button', { name: '確認' }).click()

    await expect(page.getByRole('dialog', { name: '建立角色' })).toBeHidden()
    expect(await page.evaluate(() => window.__ember!.snapshot().character)).toEqual({
      name: '艾倫',
      classId: 'warden',
      className: '守爐衛',
      level: 1,
      highestLevel: 1,
      exp: 0,
      unspentPoints: 0,
      essenceUsed: 0,
      hp: 110,
      mp: 34,
      attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 },
      satiety: 1000,
      satietyMax: 1000,
      satietyLow: false,
      reputation: 0,
      reputationTier: 'neutral',
      recoveryRecords: [],
      nextRecordId: 1,
      derived: { meleeDamage: 15, meleeHit: 21, rangedDamage: 10, rangedHit: 11, dodge: 10, defense: 6, hpMax: 110, hpRegen: 6, magicDamage: 0, mpMax: 34, mpRegen: 4, magicResist: 0, attackSpeed: 100, moveSpeed: 100, damageReduction: 0, companionPowerPct: 0, healBonus: 0, carryCapacity: 90 },
      essenceLimit: 5,
      reset: {
        base: { str: 10, dex: 8, con: 10, int: 6, spi: 6 },
        creationPoints: 12,
        creationCaps: { str: 18, dex: 16, con: 18, int: 16, spi: 16 },
        levelPoints: 0,
        essencePoints: 0,
        extraPoints: 0,
        attributeCap: 35,
      },
    })
    const start = await page.evaluate(() => window.__ember!.snapshot().player)
    const point = await page.evaluate(tile => window.__ember!.clientPointOf(tile), { x: start.x + 3, y: start.y })
    await page.mouse.click(point.x, point.y)
    await expect.poll(() => page.evaluate(() => window.__ember!.snapshot().player.x)).toBeGreaterThan(start.x)
  })

  test('建角前按 C 不會開出角色資訊視窗', async ({ page }) => {
    await page.locator('body').press('KeyC')

    await expect(page.getByRole('dialog', { name: '角色資訊' })).toBeHidden()
  })
})

test.describe('角色資訊視窗', () => {
  test.beforeEach(async ({ page }) => {
    await openGame(page)
    await createCharacter(page)
  })

  test('按 C 開關，顯示名稱、等級、經驗、屬性與衍生數值，沒有可用點數時不能分配', async ({ page }) => {
    const characterWindow = page.getByRole('dialog', { name: '角色資訊' })
    await expect(characterWindow).toBeHidden()

    await page.keyboard.press('KeyC')

    await expect(characterWindow).toBeVisible()
    await expect(page.getByTestId('info-name')).toHaveText('艾倫')
    await expect(page.getByTestId('info-class')).toHaveText('守爐衛')
    await expect(page.getByTestId('info-level')).toHaveText('1')
    await expect(page.getByTestId('info-exp')).toHaveText('0')
    await expect(page.getByTestId('info-hp')).toHaveText('110 / 110')
    await expect(page.getByTestId('info-mp')).toHaveText('34 / 34')
    await expect(page.getByTestId('info-essence')).toHaveText('0 / 5')
    await expect(characterWindow.getByText('餘燼精華 已用／上限')).toBeVisible()
    await expect(characterWindow.getByText('未分配點數')).toBeVisible()
    await expect(characterWindow.locator('[data-testid^="stat-"]')).toHaveCount(18)
    await expect(page.getByTestId('attribute-str')).toHaveText('14')
    await expect(page.getByTestId('attribute-dex')).toHaveText('10')
    await expect(page.getByTestId('attribute-con')).toHaveText('12')
    await expect(page.getByTestId('attribute-int')).toHaveText('8')
    await expect(page.getByTestId('attribute-spi')).toHaveText('8')
    await expect(page.getByTestId('stat-meleeDamage')).toHaveText('15')
    await expect(page.getByTestId('stat-defense')).toHaveText('6')
    await expect(page.getByTestId('remaining')).toHaveText('0')
    await expect(characterWindow.getByRole('button', { name: /增加/ })).toHaveCount(0)

    await page.keyboard.press('KeyC')

    await expect(characterWindow).toBeHidden()
  })

  test('視窗開著時，點視窗不會穿透成地面移動；關掉後同一個位置點得動', async ({ page }) => {
    await page.keyboard.press('KeyC')
    const box = (await page.getByRole('dialog', { name: '角色資訊' }).boundingBox())!
    const inside = { x: box.x + box.width / 2, y: box.y + 8 }

    await expectPlayerStaysStill(page, () => page.mouse.click(inside.x, inside.y))

    await page.keyboard.press('KeyC')
    await page.mouse.click(inside.x, inside.y)
    await expect
      .poll(() => page.evaluate(() => window.__ember!.snapshot().player.destination))
      .not.toBeNull()
  })
})

test('建角後進入城鎮，可以走動', async ({ page }) => {
  await enterTown(page)

  const start = await page.evaluate(() => window.__ember!.snapshot().player)
  const point = await page.evaluate(tile => window.__ember!.clientPointOf(tile), { x: start.x - 3, y: start.y })
  await page.mouse.click(point.x, point.y)

  await expect.poll(() => page.evaluate(() => window.__ember!.snapshot().player.x)).toBeLessThan(start.x)
})
