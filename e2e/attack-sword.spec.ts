import { expect, test } from '@playwright/test'
import { clickTile, loadSave, snapshotOf, wardenSave, fieldEntrance } from './support'

test('滑鼠移到可點的甲蟲上才顯示劍尖游標，移到底欄即還原', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'field', ...fieldEntrance } }))
  const canvas = page.locator('canvas').first()
  const { monsters: [beetle], player } = await snapshotOf(page)
  const point = await page.evaluate(tile => window.__ember!.clientPointOf(tile), beetle)
  await page.mouse.move(point.x, point.y - 5)
  const swordUrl = new URL('/illustrations/ui/attack-sword.png', page.url()).href
  const cursor = `url("${swordUrl}") 1 1, pointer`
  await expect(canvas).toHaveCSS('cursor', cursor)
  const size = await page.evaluate(async src => {
    const image = new Image()
    image.src = src
    await image.decode()
    return [image.naturalWidth, image.naturalHeight]
  }, swordUrl)
  expect(size).toEqual([32, 32])
  const ground = await page.evaluate(tile => window.__ember!.clientPointOf(tile), player)
  await page.mouse.move(ground.x, ground.y)
  await expect(canvas).toHaveCSS('cursor', 'auto')
  await page.mouse.move(point.x, point.y - 5)
  await expect(canvas).toHaveCSS('cursor', cursor)
  const bounds = (await canvas.boundingBox())!
  await page.mouse.move(point.x, bounds.y + bounds.height - 8)
  await expect(canvas).toHaveCSS('cursor', 'auto')
})

test('指到怪物就在牠頭上顯示名稱，移開消失，鎖定後只留名條', async ({ page }) => {
  await page.clock.install()
  await loadSave(page, wardenSave({ player: { mapId: 'field', ...fieldEntrance } }))
  await page.clock.pauseAt(new Date(Date.now() + 1000))
  const { monsters: [first, second], player } = await snapshotOf(page)
  const art = () => page.evaluate(() => window.__ember!.art())
  const pointAt = async (tile: { x: number; y: number }, lift = 0) => {
    const point = await page.evaluate(tile => window.__ember!.clientPointOf(tile), tile)
    await page.mouse.move(point.x, point.y - lift)
    await page.clock.runFor(48)
  }
  await pointAt(player)
  expect((await art()).hoverName).toBeNull()

  await pointAt(first, 5)
  expect(await art()).toMatchObject({ hoverName: { id: first.id, name: '灰燼甲蟲' }, targetBar: null })
  await pointAt(player)
  expect((await art()).hoverName).toBeNull()

  await clickTile(page, first)
  await page.clock.runFor(48)
  await pointAt((await snapshotOf(page)).monsters.find(monster => monster.id === first.id)!, 5)
  expect(await art()).toMatchObject({ hoverName: null, targetBar: { id: first.id } })
  await pointAt((await snapshotOf(page)).monsters.find(monster => monster.id === second.id)!, 5)
  expect(await art()).toMatchObject({ hoverName: { id: second.id }, targetBar: { id: first.id } })
})

test('追擊時移開滑鼠仍有鎖定劍標，換怪時移到另一隻，點地時消失', async ({ page }) => {
  await page.clock.install()
  await loadSave(page, wardenSave({ player: { mapId: 'field', ...fieldEntrance } }))
  await page.clock.pauseAt(new Date(Date.now() + 1000))
  const { monsters: [first, second], player } = await snapshotOf(page)
  const sword = () => page.evaluate(() => window.__ember!.art().targetSword)
  expect(await sword()).toBeNull()
  await clickTile(page, first)
  await page.mouse.move(960, 980)
  await page.clock.runFor(160)
  expect((await snapshotOf(page)).player.target).toBe(first.id)
  const mark = await sword()
  expect(mark).toMatchObject({ texture: 'items/iron-sword' })

  await clickTile(page, second)
  await page.clock.runFor(48)
  expect((await snapshotOf(page)).player.target).toBe(second.id)
  expect(await sword()).toMatchObject({ texture: 'items/iron-sword' })
  expect(await sword()).not.toEqual(mark)

  await clickTile(page, player)
  await page.clock.runFor(48)
  expect((await snapshotOf(page)).player.target).toBeNull()
  expect(await sword()).toBeNull()
})

test('擊倒甲蟲後鎖定劍標與血條一起消失', async ({ page }) => {
  await loadSave(page, wardenSave({ player: { mapId: 'field', ...fieldEntrance } }))
  const [beetle] = (await snapshotOf(page)).monsters
  await clickTile(page, beetle)
  const art = () => page.evaluate(() => window.__ember!.art())
  await expect.poll(art).toMatchObject({ targetBar: { id: beetle.id }, targetSword: { texture: 'items/iron-sword' } })
  await expect.poll(() => page.evaluate(() => window.__ember!.messages()), { timeout: 30_000 }).toContain('你擊倒了灰燼甲蟲')
  expect(await art()).toMatchObject({ targetBar: null, targetSword: null })
})

for (const [edge, x, y, index, scale] of [
  ['左側', 29, 8, 2, 1], ['首領提示下方', 44, 7, 0, 1], ['右下角', 20, 10, 3, 2], ['小地圖旁', 33, 7, 0, 1],
  ['區域資訊旁', 17, 18, 2, 1],
] as const) {
  test(`鎖定畫面${edge}的甲蟲時，整把劍留在可見範圍`, async ({ page }) => {
    await page.setViewportSize({ width: 960 * scale, height: 540 * scale })
    await page.clock.install()
    await loadSave(page, wardenSave({ player: { mapId: 'field', x, y } }))
    await page.clock.pauseAt(new Date(Date.now() + 1000))
    const beetle = (await snapshotOf(page)).monsters[index]
    await clickTile(page, beetle)
    await page.clock.runFor(48)
    const { mark, foot } = await page.evaluate(tile => {
      const scene = window.__ember!
      const sword = scene.art().targetSword!
      const scroll = scene.land().scroll
      return { mark: { x: sword.x - scroll.x, y: sword.y - scroll.y }, foot: scene.clientPointOf(tile) }
    }, beetle)
    expect((await page.locator('canvas').first().boundingBox())!.width).toBe(960 * scale)
    expect(mark.x).toBeGreaterThanOrEqual(20)
    expect(mark.x).toBeLessThanOrEqual(940)
    expect(mark.y).toBeGreaterThanOrEqual(edge === '首領提示下方' ? 50 : 20)
    expect(mark.y).toBeLessThanOrEqual(424)
    expect(Math.abs(mark.x - foot.x / scale)).toBeGreaterThan(26)
    if (edge === '區域資訊旁') {
      const zone = (await page.locator('#overlay .premise').boundingBox())!
      expect(mark.x + 20).toBeLessThan(zone.x)
    }
    if (edge === '小地圖旁') {
      const map = page.getByRole('region', { name: '小地圖' })
      const box = (await map.boundingBox())!
      expect(mark.x + 20).toBeLessThan(box.x)
      await map.getByRole('button', { name: '收合小地圖' }).click()
      await page.clock.runFor(48)
      const after = await page.evaluate(() => window.__ember!.art().targetSword!.x - window.__ember!.land().scroll.x)
      expect(after).toBeGreaterThan(foot.x)
    }
  })
}
