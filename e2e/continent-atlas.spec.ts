import { expect, test, type Locator, type Page } from '@playwright/test'
import { landing } from '../src/core/test-places'
import { loadSave, snapshotOf, wardenSave } from './support'

const inTown = { player: { mapId: 'town', x: 11, y: 12 } }
const inDungeon = { player: { mapId: 'dungeon', ...landing('field', 'dungeon') } }

async function openAtlas(page: Page) {
  await page.keyboard.press('g')
  const atlas = page.getByRole('dialog', { name: '世界地圖' })
  await expect(atlas).toBeVisible()
  return atlas
}

const overview = (atlas: Locator) => atlas.getByRole('img', { name: '大陸地圖' })
const areaMap = (atlas: Locator, name: string) => atlas.getByRole('img', { name: name + '地形圖' })
const label = (atlas: Locator, name: string) => atlas.locator('.continent-label[data-place="' + name + '"]').first()
const row = (atlas: Locator, name: string) => atlas.locator('aside .places button').filter({ hasText: name })

/** 點大陸圖上某一格（大陸座標）。 */
async function clickCell(page: Page, atlas: Locator, x: number, y: number) {
  const at = await atlas.locator('.continent-map').evaluate((node, cell) => {
    const point = new DOMPoint(cell.x, cell.y).matrixTransform((node as SVGGElement).getScreenCTM()!)
    return { x: point.x, y: point.y }
  }, { x, y })
  await page.mouse.click(at.x, at.y)
}

test('戶外打開先見大陸頁，回到目前位置進單區頁，圖例與說明跟著換', async ({ page }) => {
  await loadSave(page, wardenSave(inTown))
  const atlas = await openAtlas(page)

  await expect(overview(atlas)).toBeVisible()
  await expect(atlas.locator('.continent-self')).toHaveCount(1)
  await expect(atlas.locator('.legend')).toContainText('官道')
  await expect(atlas.locator('.legend')).toContainText('航線')
  await expect(atlas.locator('output')).toContainText('點地圖上的一區')
  for (const name of ['爐火鎮', '餘燼渡', '灰冠堡', '引燈港', '近野外', '鏽蝕荒原西岸', '熄燈聖殿', '回燈塔']) {
    await expect(label(atlas, name)).toBeVisible()
  }
  await expect(atlas.locator('.continent-door')).toHaveCount(7)
  await expect(atlas.locator('.continent-sea')).toHaveCount(1)

  await atlas.getByRole('button', { name: '回到目前位置' }).click()

  await expect(areaMap(atlas, '爐火鎮')).toBeVisible()
  await expect(atlas.locator('.legend')).toContainText('不可走')
  await expect(atlas.locator('.legend')).not.toContainText('航線')
  await expect(atlas.locator('output')).toContainText('點選空地或地標')
})

test('獨立場景先見目前場景，切到大陸頁不畫自己，再回得來', async ({ page }) => {
  await loadSave(page, wardenSave(inDungeon))
  const atlas = await openAtlas(page)
  await expect(areaMap(atlas, '地城')).toBeVisible()

  await atlas.getByRole('button', { name: '查看大陸' }).click()

  await expect(overview(atlas)).toBeVisible()
  await expect(atlas.locator('.continent-self')).toHaveCount(0)
  await atlas.getByRole('button', { name: '回到目前位置' }).click()
  await expect(areaMap(atlas, '地城')).toBeVisible()
})

test('大陸頁開著時縮放視窗會重排；離開後再縮放不蓋掉單區頁', async ({ page }) => {
  await loadSave(page, wardenSave(inTown))
  const atlas = await openAtlas(page)
  const fits = () => atlas.locator('.chart').evaluate(chart => {
    const svg = chart.querySelector('svg')!
    return svg.viewBox.baseVal.width === chart.clientWidth && svg.viewBox.baseVal.height === chart.clientHeight
  })

  await page.setViewportSize({ width: 960, height: 540 })
  await expect.poll(fits).toBe(true)
  await atlas.getByRole('button', { name: '查看野外', exact: true }).click()
  await page.setViewportSize({ width: 1280, height: 720 })

  await expect(areaMap(atlas, '野外')).toBeVisible()
  await expect(overview(atlas)).toHaveCount(0)
})

test('點地圖上的區、標籤、入口與清單都進那張圖的單區頁', async ({ page }) => {
  await loadSave(page, wardenSave(inTown))
  const atlas = await openAtlas(page)
  const back = () => atlas.getByRole('button', { name: '查看大陸' }).click()
  const before = await snapshotOf(page)

  // 灰沼西南一角，避開中央的標籤。
  await clickCell(page, atlas, 160, 122)
  await expect(areaMap(atlas, '灰沼')).toBeVisible()
  await back()
  await label(atlas, '焦風峽谷').click()
  await expect(areaMap(atlas, '焦風峽谷')).toBeVisible()
  await back()
  await label(atlas, '熄火礦坑').click()
  await expect(areaMap(atlas, '熄火礦坑')).toBeVisible()
  await back()
  await atlas.locator('.continent-door[data-place="熄燈聖殿"]').click()
  await expect(areaMap(atlas, '熄燈聖殿')).toBeVisible()
  await back()
  await row(atlas, '野外深處').click()
  await expect(areaMap(atlas, '野外')).toBeVisible()

  // 大陸頁本身不引路。
  expect((await snapshotOf(page)).player).toEqual(before.player)
})

test('鍵盤 Tab 到清單按 Enter 進單區頁，焦點看得到，Esc 關閉', async ({ page }) => {
  await loadSave(page, wardenSave(inTown))
  const atlas = await openAtlas(page)
  const target = row(atlas, '風鳴高地')
  for (let i = 0; i < 40 && !await target.evaluate(node => node === document.activeElement); i++) await page.keyboard.press('Tab')
  await expect(target).toBeFocused()
  await expect(target).toHaveCSS('outline-style', 'solid')
  await expect(label(atlas, '風鳴高地')).toHaveClass(/selected/)

  await page.keyboard.press('Enter')

  await expect(areaMap(atlas, '風鳴高地')).toBeVisible()
  const tab = atlas.getByRole('button', { name: '查看風鳴高地' })
  await expect(tab).toBeFocused()
  await expect(tab).toHaveCSS('outline-style', 'solid')
  await page.keyboard.press('Escape')
  await expect(atlas).toBeHidden()
})

test('600×800 直向時引線不從別的標籤底下穿過', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 800 })
  await loadSave(page, wardenSave(inTown))
  const atlas = await openAtlas(page)
  await expect(atlas.locator('.continent-label')).toHaveCount(20)

  const { leaders, buried } = await atlas.locator('svg.continent').evaluate(svg => {
    const boxes = Array.from(svg.querySelectorAll('.continent-label'), node => ({ name: node.getAttribute('data-place'), box: (node.querySelector('rect') as SVGRectElement).getBBox() }))
    const lines = Array.from(svg.querySelectorAll('.continent-leaders path'), path => path.getAttribute('d')!.match(/[\d.]+/g)!.map(Number))
    return {
      leaders: lines.length,
      // 沿引線取樣；終點落在自己的框邊上，框往內縮一像素就不會算到它。
      buried: lines.flatMap(([x1, y1, x2, y2]) => boxes
        .filter(({ box }) => Array.from({ length: 201 }, (_, i) => i / 200).some(t => {
          const x = x1! + (x2! - x1!) * t, y = y1! + (y2! - y1!) * t
          return x > box.x + 1 && x < box.x + box.width - 1 && y > box.y + 1 && y < box.y + box.height - 1
        }))
        .map(({ name }) => name)),
    }
  })

  expect(leaders).toBeGreaterThan(0)
  expect(buried).toEqual([])
})

// 南端海岸（引燈港、船塢、兩個入口）最擠；港口與聖殿入口旁各驗一次自己的記號。
const places = [['爐火鎮', inTown], ['引燈港', { player: { mapId: 'port', x: 11, y: 12 } }], ['聖殿入口旁', { player: { mapId: 'canyon', x: 18, y: 59 } }]] as const
for (const [where, save] of places) {
  for (const [width, height] of [[1920, 1080], [1440, 810], [1280, 720], [960, 540], [960, 432], [800, 450], [600, 800]] as const) {
    test(`${width}×${height} 在${where}：標籤、入口與自己兩兩不重疊，也沒超出圖表區`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await loadSave(page, wardenSave(save))
      const atlas = await openAtlas(page)
      // 4 座據點、7 個入口門口、9 個區。
      await expect(atlas.locator('.continent-label')).toHaveCount(20)

      const { frame, marks } = await atlas.locator('.chart').evaluate(chart => ({
        frame: chart.getBoundingClientRect().toJSON() as DOMRect,
        marks: Array.from(chart.querySelectorAll('.continent-label, .continent-door, .continent-self'), node => ({
          name: node.getAttribute('data-place') ?? '自己', box: node.getBoundingClientRect().toJSON() as DOMRect,
        })),
      }))

      expect(marks).toHaveLength(28)
      const outside = marks.filter(({ box }) => box.left < frame.left || box.right > frame.right || box.top < frame.top || box.bottom > frame.bottom)
      expect(outside.map(mark => mark.name)).toEqual([])
      const clashes = marks.flatMap((a, i) => marks.slice(i + 1)
        .filter(b => a.box.left < b.box.right && b.box.left < a.box.right && a.box.top < b.box.bottom && b.box.top < a.box.bottom)
        .map(b => a.name + '／' + b.name))
      expect(clashes).toEqual([])
    })
  }
}
