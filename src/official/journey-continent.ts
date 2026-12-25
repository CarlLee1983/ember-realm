import { continentOf } from '../continent'
import { continentSvg } from '../continent-chart'
import { continentHit, continentKeys } from '../continent-page'
import { withOverland } from '../core/overland'
import { huntWorld } from '../data/hunts'

const continent = continentOf(withOverland(huntWorld), [])!

/** 旅程頁的大陸總覽圖。寬度改變就重畫；open 收到被點的圖與它的名稱。 */
export function mountOverview(section: HTMLElement, open: (mapId: string, place?: string) => void): void {
  const figure = document.createElement('figure')
  figure.className = 'journey-continent'
  const chart = document.createElement('div')
  chart.className = 'journey-chart'
  const legend = document.createElement('figcaption')
  legend.className = 'continent-legend'
  legend.innerHTML = continentKeys
  figure.append(chart, legend)
  section.append(figure)
  let drawn = ''
  new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = chart
    const size = width + '×' + height
    if (!width || !height || size === drawn) return
    drawn = size
    chart.innerHTML = continentSvg(continent, { width, height })
    const svg = chart.querySelector('svg')!
    svg.onclick = event => {
      const hit = continentHit(continent, svg, event)
      if (hit) open(hit.mapId, hit.place)
    }
    svg.onpointermove = event => { svg.style.cursor = continentHit(continent, svg, event) ? 'pointer' : 'default' }
  }).observe(chart)
}
