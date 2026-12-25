import { expect, test, type Page } from '@playwright/test'
import { continentLayoutVersion, saveVersion } from '../src/core/save'
import { clickNearestMonster, enterSelectedCharacter, worldPoint, clickTile, createCharacter, emptyHotbar, noGear, openGame, snapshotOf, starterSkills, townGate, walkThroughPortal } from './support'

const storageKey = 'ember-realm:adventure'
/** 弓、法杖與隱身都在野外入口（11, 1）附近的灰燼甲蟲身上試：它們是被動怪，不會先動手。 */
const fieldEntrance = { x: 11, y: 1 }

const hudOf = (page: Page) => page.evaluate(() => window.__ember!.hud())

/** 守爐衛的存檔；hearth-wall（爐壁，護盾）30 級、hearth-quake（爐震，以自身為中心 2 格）20 級才學得到。 */
const wardenSave = (level: number, learned: readonly string[], hotbar0: string, player: { x: number; y: number }) => ({
  version: saveVersion,
  continentLayoutVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿水', classId: 'warden', level, highestLevel: level, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 100, mp: 40, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: { mapId: 'field', ...player },
  inventory: { gold: 0, pack: [], ...noGear },
  storage: [],
  learnedSkills: [...starterSkills, ...learned],
  hotbar: emptyHotbar.map((_, slot) => (slot === 0 ? { kind: 'skill', skillId: hotbar0 } : null)),
  companions: [],
  form: null,
  groundItems: [],
  visitedSettlements: ['ember-hearth'],
  bossRespawns: {},
  quests: {},
  casualMode: false,
  muted: false,
  rates: { exp: 1, gold: 1, drop: 1 },
})

/** 獵燼者的存檔：手上拿著 weapon（null 為徒手）、彈藥欄 ammo 支灰燼箭（0 為空）。 */
const hunterSave = (weapon: string | null, ammo: number) => ({
  version: saveVersion,
  continentLayoutVersion,
  savedAt: '2026-12-01T08:00:00.000Z',
  character: { name: '阿箭', classId: 'ashhunter', level: 1, highestLevel: 1, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 88, mp: 44, attributes: { str: 9, dex: 16, con: 10, int: 8, spi: 9 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
  player: { mapId: 'town', x: 11, y: 9 },
  inventory: { gold: 0, pack: [], equipment: { ...noGear.equipment, weapon: [weapon === null ? null : { itemId: weapon, enhancement: 0 }] }, ammo: ammo > 0 ? { itemId: 'ash-arrow', quantity: ammo } : null },
  storage: [],
  learnedSkills: ['precise-shot', 'cinder-arrow'],
  hotbar: emptyHotbar,
  companions: [],
  form: null,
  groundItems: [],
  visitedSettlements: ['ember-hearth'],
  bossRespawns: {},
  quests: {},
  casualMode: false,
  muted: false,
  rates: { exp: 1, gold: 1, drop: 1 },
})

async function startWith(page: Page, save: object) {
  await page.goto('/')
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), [storageKey, JSON.stringify(save)] as const)
  await page.reload()
  await enterSelectedCharacter(page)
  await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(200)
}

test.describe('狀態圖示列與護盾', () => {
  test('沒有狀態時圖示列是空的；放護盾後出現綠框的護盾圖示（帶倒數與吸收量），HP 條旁也標出護盾值', async ({ page }) => {
    await startWith(page, wardenSave(30, ['hearth-wall'], 'hearth-wall', fieldEntrance))
    await expect(page.getByTestId('status-chip')).toHaveCount(0)
    expect((await hudOf(page)).hp).toMatch(/^HP \d+ \/ \d+$/)

    await page.keyboard.press('Digit1')

    await expect.poll(async () => (await snapshotOf(page)).shield).toBeGreaterThan(40)
    // 圖示列每幀才依快照更新，快照剛出現護盾時畫面還沒跟上，所以先等畫面也出現護盾
    const chip = page.getByTestId('status-chip')
    await expect(chip).toHaveCount(1)
    const { shield, statuses } = await snapshotOf(page)
    const hud = await hudOf(page)
    await expect(chip).toHaveAttribute('data-status', 'shield')
    await expect(chip).toHaveAttribute('data-group', 'positive')
    await expect(chip.getByTestId('status-time')).toHaveText(/^(1[0-5])$/)
    await expect(chip).toHaveAttribute('title', /^護盾（吸收量 \d+）：.*（剩 (1[0-5]) 秒）$/)
    expect(statuses.map(status => status.kind)).toEqual(['shield'])
    expect(hud.hp).toContain(`（護盾 ${shield}）`)
  })

  test('隱身：圖示列出現隱身圖示與倒數秒數，時間一到就消失', async ({ page }) => {
    await openGame(page)
    await createCharacter(page, '艾倫', 'smokewalker')

    await page.keyboard.press('Digit1')

    const chip = page.getByTestId('status-chip')
    await expect(chip).toHaveCount(1)
    await expect(chip).toHaveAttribute('data-status', 'stealth')
    await expect(chip.getByTestId('status-time')).toHaveText(/^\d+$/)
    await expect(chip).toHaveCount(0, { timeout: 30_000 })
  })
})

test.describe('箭數顯示', () => {
  test('持弓：顯示彈藥欄的支數；高於門檻不警示', async ({ page }) => {
    await startWith(page, hunterSave('ash-bow', 100))

    expect((await hudOf(page)).ammo).toEqual({ text: '箭 100', warn: false })
  })

  test('持弓而箭少於 20 支或沒箭：警示色', async ({ page }) => {
    await startWith(page, hunterSave('ash-bow', 5))
    expect((await hudOf(page)).ammo).toEqual({ text: '箭 5', warn: true })

    await startWith(page, hunterSave('ash-bow', 0))
    expect((await hudOf(page)).ammo).toEqual({ text: '箭 0', warn: true })
  })

  test('徒手或拿不吃彈藥的武器時不顯示，箭仍留在彈藥欄', async ({ page }) => {
    await startWith(page, hunterSave(null, 100))

    expect((await hudOf(page)).ammo).toBeNull()
    expect((await snapshotOf(page)).inventory.ammo?.quantity).toBe(100)
  })

  test('射箭後數字跟著減少', async ({ page }) => {
    await startWith(page, { ...hunterSave('ash-bow', 100), player: { mapId: 'field', ...fieldEntrance } })
    const [target] = (await snapshotOf(page)).monsters.filter(monster => monster.id === 2)
    if (!target) throw new Error('場上沒有目標')

    await clickTile(page, target)

    await expect.poll(async () => (await hudOf(page)).ammo?.text, { timeout: 15_000 }).not.toBe('箭 100')
  })
})

test.describe('飛行動畫', () => {
  test('獵燼者射箭：每次遠程出手畫一支箭', async ({ page }) => {
    await openGame(page)
    await createCharacter(page, '艾倫', 'ashhunter')
    await walkThroughPortal(page, townGate, 'field')
    const [, target] = (await snapshotOf(page)).monsters
    if (!target) throw new Error('場上沒有目標')
    expect((await hudOf(page)).flights).toEqual({ arrow: 0, spell: 0 })

    await clickTile(page, target)

    await expect.poll(async () => (await hudOf(page)).flights.arrow, { timeout: 15_000 }).toBeGreaterThan(0)
    expect((await hudOf(page)).flights.spell).toBe(0)
    expect(await page.evaluate(() => window.__ember!.art().battleFx.recent)).not.toContain('illustrations/effects/hit')
  })

  test('火矢選敵跨過城鎮與野外邊界後仍有效，點怪不會變成普攻', async ({ page }) => {
    await openGame(page)
    await createCharacter(page, '艾倫', 'flamespeaker')
    await clickTile(page, await worldPoint(page, 'field', fieldEntrance))
    await page.keyboard.press('Digit1')
    const hint = page.getByText(/火矢.*選擇目標/)
    await expect(hint).toBeVisible()
    expect((await snapshotOf(page)).mapId).toBe('town')
    await expect.poll(async () => (await snapshotOf(page)).mapId, { timeout: 15_000 }).toBe('field')
    await expect.poll(async () => (await snapshotOf(page)).player.destination).toBeNull()
    await expect(hint).toBeVisible()
    await clickNearestMonster(page)
    expect((await snapshotOf(page)).player.target).toBeNull()
    await expect.poll(async () => (await hudOf(page)).flights.spell, { timeout: 15_000 }).toBe(1)
    const effects = () => page.evaluate(() => window.__ember!.art().battleFx.recent)
    await expect.poll(effects).toContain('flight/firebolt')
    await expect.poll(() => page.evaluate(() => window.__ember!.art().battleFx.active)).not.toContain('flight/firebolt')
    const recent = await effects()
    expect(recent).not.toContain('impact/firebolt')
    expect(recent).not.toContain('illustrations/effects/hit')
    expect(recent).not.toContain('illustrations/casts/firebolt')
  })

  test('焰語者放火矢：點快捷格或按鍵後選敵，空地不移動，Esc 可取消，點怪才射出法術', async ({ page }) => {
    await openGame(page)
    await createCharacter(page, '艾倫', 'flamespeaker')
    await walkThroughPortal(page, townGate, 'field')
    const before = await snapshotOf(page)
    const canvas = page.locator('canvas').first()
    const cursor = () => canvas.evaluate(element => getComputedStyle(element).cursor)
    const normal = await cursor()
    const hint = page.getByText(/火矢.*選擇目標.*Esc.*取消/)
    await page.getByRole('region', { name: '快捷欄' }).locator('[data-index="1"]').click()
    await expect(hint).toBeVisible()
    const ground = { x: before.player.x + 1, y: before.player.y }
    await clickTile(page, ground)
    const ring = await cursor()
    expect(ring).toMatch(/url\(.*ellipse.*rx='20' ry='10'.*\) 24 16, auto/)
    const enemy = await page.evaluate(() => {
      const scene = window.__ember!
      const monster = scene.snapshot().monsters.find(m => m.id === 2)
      if (!monster) throw new Error('場上沒有灰燼甲蟲')
      return scene.clientPointOf(monster)
    })
    await page.mouse.move(enemy.x, enemy.y - 5)
    await expect(canvas).toHaveCSS('cursor', /url\(.*ellipse.*rx='16' ry='8'.*\) 24 16, pointer/)
    expect(await cursor()).not.toBe(ring)
    const empty = await page.evaluate(tile => window.__ember!.clientPointOf(tile), ground)
    await page.mouse.move(empty.x, empty.y)
    await expect(canvas).toHaveCSS('cursor', ring)
    await expect(hint).toBeVisible()
    expect((await snapshotOf(page)).player).toEqual(before.player)
    await page.keyboard.press('Escape')
    await expect(hint).toBeHidden()
    await expect(canvas).toHaveCSS('cursor', normal)
    expect((await snapshotOf(page)).character?.mp).toBe(before.character?.mp)
    expect(await page.evaluate(() => window.__ember!.audio().cues['cast-fire'] ?? 0)).toBe(0)

    await page.keyboard.press('Digit1')
    await expect(hint).toBeVisible()
    await clickNearestMonster(page)
    await expect(hint).toBeHidden()
    expect((await snapshotOf(page)).player.target).toBeNull()
    await expect.poll(async () => (await hudOf(page)).flights.spell, { timeout: 15_000 }).toBe(1)

    await expect.poll(() => page.evaluate(() => window.__ember!.audio().cues['cast-fire'])).toBe(1)
    const locked = await clickNearestMonster(page)
    await expect.poll(async () => (await snapshotOf(page)).player.target).toBe(locked.id)
    await page.keyboard.press('Digit1')
    await expect(hint).toBeVisible()
    await page.getByRole('button', { name: '快捷欄第2頁' }).click()
    await expect(hint).toBeHidden()
  })
})

test('範圍預覽：滑鼠停在以自身為中心的範圍技能上，標出 2 格內的怪物；移開就清掉', async ({ page }) => {
  await startWith(page, wardenSave(20, ['hearth-quake'], 'hearth-quake', { x: 10, y: 4 }))
  const centre = await worldPoint(page, 'field', { x: 10, y: 4 })
  const near = (await snapshotOf(page)).monsters.filter(monster => Math.max(Math.abs(monster.x - centre.x), Math.abs(monster.y - centre.y)) <= 2).map(monster => monster.id)
  expect(near).toEqual([2])
  expect((await hudOf(page)).preview).toEqual([])

  await page.getByRole('region', { name: '快捷欄' }).locator('[data-index="1"]').hover()

  await expect.poll(async () => (await hudOf(page)).preview).toEqual(near)

  await page.getByRole('region', { name: '快捷欄' }).locator('[data-index="4"]').hover()
  await expect.poll(async () => (await hudOf(page)).preview).toEqual([])
})
