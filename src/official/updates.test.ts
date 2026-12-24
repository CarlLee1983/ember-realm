import { expect, it } from 'vitest'
import changelog from '../../CHANGELOG.md?raw'
import readme from '../../README.md?raw'
import manifest from '../../package.json'
import { catalog } from './catalog'
import type { Category } from './types'
import { latest, releases } from './updates'

it('公告依發行日由新到舊，版本不重複', () => {
  const dates = releases.map(release => release.date)
  expect(dates).toEqual([...dates].sort().reverse())
  expect(new Set(releases.map(release => release.version)).size).toBe(releases.length)
})

it('最新公告的版號和 package.json、README、更新紀錄一致', () => {
  expect(latest.version).toBe('v' + manifest.version)
  expect(readme).toContain('## ' + latest.version + ' ' + latest.title)
  expect(readme).toContain('#updates/' + latest.version)
  const headings = [...changelog.matchAll(/^## (v[\d.]+)（([\d-]+)）$/gm)].map(([, version, date]) => [version, date])
  expect(headings).toEqual(releases.map(release => [release.version, release.date]))
})

it('公告的圖鑑連結與橫幅圖都存在', () => {
  const maps = Object.keys(import.meta.glob('/public/illustrations/maps/*.png', { query: '?url' }))
  const missing = releases.flatMap(release => [
    ...(maps.includes('/public/illustrations/maps/' + release.map + '.png') ? [] : [release.map]),
    ...release.notes.flatMap(([, text]) => [...text.matchAll(/href="#book\/([^/"]+)(?:\/([^"]+))?"/g)])
      .filter(([, category, id]) => !catalog[category as Category]?.some(card => !id || card.id === id))
      .map(([href]) => release.version + ' ' + href),
  ])
  expect(missing).toEqual([])
})
