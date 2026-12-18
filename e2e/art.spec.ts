import { expect, test, type Page } from '@playwright/test'
import { saveVersion } from '../src/core/save'
import { selectPackItem, clickTile, emptyHotbar, enterField, enterSelectedCharacter, snapshotOf, noGear, starterSkills } from './support'

const storageKey = 'ember-realm:adventure'

/** 十張地圖各自一個站位；背包、快捷欄與腳邊的掉落物都帶齊，截圖才看得到各種圖。 */
const scenes = [
  { name: 'town', at: { x: 11, y: 9 } },
  { name: 'field', at: { x: 11, y: 8 } },
  { name: 'dungeon', at: { x: 11, y: 4 } },
  { name: 'ferry', at: { x: 11, y: 5 } },
  { name: 'wastes', at: { x: 12, y: 2 } },
  { name: 'mine', at: { x: 12, y: 6 } },
  { name: 'keep', at: { x: 13, y: 5 } },
  { name: 'marsh', at: { x: 11, y: 4 } },
  { name: 'canyon', at: { x: 11, y: 4 } },
  { name: 'temple', at: { x: 11, y: 4 } },
] as const

function saveAt(mapId: string, at: { x: number; y: number }) {
  const ground = (dx: number, dy: number, loot: object) => ({ mapId, x: at.x + dx, y: at.y + dy, remainingMs: 120_000, loot })
  return {
    version: saveVersion,
    savedAt: '2026-12-01T08:00:00.000Z',
    character: { name: '阿水', classId: 'warden', level: 1, highestLevel: 1, exp: 0, unspentPoints: 0, essenceUsed: 0, hp: 110, mp: 34, attributes: { str: 14, dex: 10, con: 12, int: 8, spi: 8 }, satiety: 1000, reputation: 0, recoveryRecords: [], nextRecordId: 1 },
    player: { mapId, ...at },
    inventory: {
      gold: 120,
      pack: [
        { itemId: 'hp-potion', quantity: 3 },
        { itemId: 'ash-shell', quantity: 2 },
      ],
      ...noGear,
    },
    storage: [],
    learnedSkills: starterSkills,
    hotbar: [{ kind: 'skill', skillId: 'flame-strike' }, { kind: 'skill', skillId: 'ash-ward' }, { kind: 'item', itemId: 'hp-potion' }, ...emptyHotbar.slice(3)],
    companions: [],
    form: null,
    groundItems: [
      ground(2, 0, { kind: 'gold', amount: 7 }),
      ground(0, 2, { kind: 'item', itemId: 'iron-sword', quantity: 1 }),
      ground(-2, 0, { kind: 'item', itemId: 'magma-axe', quantity: 1 }),
    ],
    visitedSettlements: ['ember-hearth'],
    bossRespawns: {},
    quests: {},
    casualMode: false,
    muted: false,
    rates: { exp: 1, gold: 1, drop: 1 },
  }
}

async function openSavedGame(page: Page, save: object) {
  await page.goto('/')
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), [storageKey, JSON.stringify(save)] as const)
  await page.reload()
  await enterSelectedCharacter(page)
  // 場景跑過幾幀之後鏡頭才就位。
  await expect.poll(async () => (await snapshotOf(page)).timeMs).toBeGreaterThan(300)
}

/** 遊戲畫布世界區（面板以上）的畫素統計：不同顏色的數量與非背景色的比例。 */
function worldPixels(page: Page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas')
    const context = canvas?.getContext('2d')
    if (!canvas || !context) throw new Error('找不到遊戲畫布')
    const { data } = context.getImageData(0, 0, canvas.width, Math.floor(canvas.height * (540 - 96) / 540))
    const colors = new Set<number>()
    let background = 0
    for (let i = 0; i < data.length; i += 4) {
      const [r = 0, g = 0, b = 0] = [data[i], data[i + 1], data[i + 2]]
      colors.add((r << 16) | (g << 8) | b)
      if (r === 0x14 && g === 0x11 && b === 0x0d) background++
    }
    return { colors: colors.size, backgroundShare: background / (data.length / 4) }
  })
}

for (const { name, at } of scenes) {
  test(`${name}場景：美術都載入、畫面不是空白`, async ({ page }) => {
    await openSavedGame(page, saveAt(name, at))
    const art = await page.evaluate(() => window.__ember!.art())
    expect(art.total).toBeGreaterThan(0)
    expect(art.missing).toEqual([])
    expect((await snapshotOf(page)).mapId).toBe(name)
    expect(await page.evaluate(() => window.__ember!.drawnMapId())).toBe(name)

    const pixels = await worldPixels(page)
    expect(pixels.colors).toBeGreaterThan(150)
    expect(pixels.backgroundShare).toBeLessThan(0.5)
    await page.screenshot({ path: test.info().outputPath(`art-${name}.png`) })
  })
}

test('視窗裡的道具與技能圖示是真的圖檔（132 或 144 像素），不是破圖', async ({ page }) => {
  await openSavedGame(page, saveAt('town', scenes[0].at))
  await page.keyboard.press('Tab')
  const inventory = page.getByRole('dialog', { name: '背包' })
  await selectPackItem(page, '灰燼甲殼')
  await expect(inventory.getByText('灰燼甲殼')).toBeVisible()
  const icons = inventory.getByTestId('pack-item').locator('img.icon')
  await expect(icons.first()).toBeVisible()
  // 圖檔是非同步載入的，等到都量得出寬度。
  await expect.poll(() => icons.evaluateAll(images => images.map(image => (image as HTMLImageElement).naturalWidth))).toEqual([132, 132])
  await page.screenshot({ path: test.info().outputPath('art-inventory.png') })
  await page.keyboard.press('Tab')
  await page.keyboard.press('KeyK')
  const skills = page.getByRole('dialog', { name: '技能' })
  for (const [tab, count] of [['已學', 2], ['未學', 8], ['被動', 1]] as const) {
    await skills.getByRole('button', { name: tab }).click()
    const icons = skills.locator('button img.icon')
    await expect(icons).toHaveCount(count)
    await expect.poll(() => icons.evaluateAll(images => images.map(node => {
      const image = node as HTMLImageElement
      return image.naturalWidth === image.naturalHeight && [132, 144].includes(image.naturalWidth)
    }))).toEqual(Array(count).fill(true))
  }
})

/** 在點擊前開始逐幀取樣，避免忙碌時漏掉短暫的移動。三種姿勢必須來自同一個角色。 */
async function checkPoses(page: Page, actor: 'player' | number, target: { x: number; y: number }) {
  const [poses] = await Promise.all([
    page.evaluate(id => new Promise<string[]>(resolve => {
      const seen = new Set<string>()
      const start = performance.now()
      const tick = () => {
        const art = window.__ember!.art()
        const pose = id === 'player' ? art.playerPose : art.monsterPoses[id]
        if (pose) seen.add(pose)
        if (seen.size === 3 || performance.now() - start > 40_000) resolve([...seen])
        else requestAnimationFrame(tick)
      }
      tick()
    }), actor),
    clickTile(page, target),
  ])
  expect(poses).toEqual(['idle', 'move', 'attack'])
}

test('玩家有待機、移動、攻擊三種姿勢：站著待機、走向怪物時移動、打怪時出手', async ({ page }) => {
  test.setTimeout(120_000)
  await enterField(page)
  await page.waitForFunction(() => window.__ember!.art().playerPose === 'idle', null, { polling: 'raf', timeout: 10_000 })
  const first = (await snapshotOf(page)).monsters[0]
  if (!first) throw new Error('場上沒有怪物')
  await checkPoses(page, 'player', first)
  await page.screenshot({ path: test.info().outputPath('art-combat.png') })
})

test('怪物有待機、移動、攻擊三種姿勢：主動怪看到玩家追上來、咬下去', async ({ page }) => {
  test.setTimeout(120_000)
  // 灰燼野狼的視野是六格。先站在七格外，等鏡頭就位再走進視野。
  await openSavedGame(page, saveAt('field', { x: 14, y: 23 }))
  const { spawn, target } = await page.evaluate(() => ({
    spawn: window.__ember!.worldPoint('field', { x: 17, y: 30 }),
    target: window.__ember!.worldPoint('field', { x: 14, y: 26 }),
  }))
  const wolf = (await snapshotOf(page)).monsters.find(m => m.kind === 'ash-wolf' && m.x === spawn.x && m.y === spawn.y)
  if (!wolf) throw new Error('野外找不到待機的灰燼野狼')
  await checkPoses(page, wolf.id, target)
})
