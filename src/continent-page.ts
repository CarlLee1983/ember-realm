import { inRect, tileOf, type Tile } from './core/map'
import { continentMapAt, levelText, type Continent, type Levels } from './continent'
import { continentSvg } from './continent-chart'
import type { ChartSize } from './continent-layout'
import './continent.css'

/** 不含「自己」的圖例，官網用。 */
export const continentKeys = '<span class="key-town">據點</span><span class="key-road">官道</span>'
  + '<span class="key-trail">小徑</span><span class="key-door">入口</span><span class="key-sea">航線</span>'
export const continentLegend = '<span class="key-self">▲ 自己</span>' + continentKeys

/** 大陸圖上被指到的圖；指到標籤、記號或練功區時帶它的名稱。 */
export function continentHit(continent: Continent, svg: SVGSVGElement, event: MouseEvent): { mapId: string; place?: string } | undefined {
  const marked = (event.target as Element).closest<SVGElement>('[data-map]')
  if (marked) return { mapId: marked.dataset.map!, place: marked.dataset.place }
  const ground = svg.querySelector<SVGGElement>('.continent-map')!
  const tile = tileOf(new DOMPoint(event.clientX, event.clientY).matrixTransform(ground.getScreenCTM()!.inverse()))
  const mapId = continentMapAt(continent, tile)
  return mapId ? { mapId, place: continent.areas.find(area => area.mapId === mapId && inRect(area.rect, tile))?.name } : undefined
}

/** 圖表區大小一變就重畫大陸圖，並接上點擊與游標。draw 依現在的大小重畫；不用圖時呼叫 dispose。 */
export function watchContinent(continent: Continent, chart: HTMLElement, { options, open, drawn }: {
  readonly options: (width: number) => Omit<ChartSize, 'width' | 'height'>
  readonly open: (mapId: string, place?: string) => void
  readonly drawn?: () => void
}) {
  let last = ''
  function draw() {
    const { clientWidth: width, clientHeight: height } = chart
    const size = width + '×' + height
    if (!width || !height || size === last) return
    last = size
    chart.innerHTML = continentSvg(continent, { width, height, ...options(width) })
    const svg = chart.querySelector('svg')!
    svg.onclick = event => {
      const hit = continentHit(continent, svg, event)
      if (hit) open(hit.mapId, hit.place)
    }
    svg.onpointermove = event => { svg.style.cursor = continentHit(continent, svg, event) ? 'pointer' : 'default' }
    drawn?.()
  }
  const observer = new ResizeObserver(draw)
  observer.observe(chart)
  return { draw, dispose: () => observer.disconnect() }
}

interface PageParts {
  readonly chart: HTMLElement
  readonly list: HTMLElement
  readonly here?: Tile
  readonly enter: (mapId: string) => void
}

/** 大陸頁的圖與右側清單。draw 依圖表區現在的大小重畫；離開這一頁時呼叫 dispose。 */
export function mountContinent(continent: Continent, { chart, list, here, enter }: PageParts) {
  let selected: string | undefined
  const highlight = (name?: string) => {
    selected = name
    chart.querySelectorAll<SVGElement>('[data-place]').forEach(node => node.classList.toggle('selected', node.dataset.place === name))
  }
  const section = (title: string, places: readonly { mapId: string; name: string; levels?: Levels }[], kind: string) => {
    const heading = document.createElement('h4')
    heading.textContent = title
    list.append(heading, ...places.map(place => {
      const row = document.createElement('button')
      row.className = kind
      row.append(place.name)
      if (place.levels) {
        const levels = document.createElement('small')
        levels.textContent = levelText(place.levels)
        row.append(levels)
      }
      row.onclick = () => enter(place.mapId)
      row.onpointerenter = row.onfocus = () => highlight(place.name)
      row.onpointerleave = row.onblur = () => highlight()
      return row
    }))
  }
  list.replaceChildren()
  section('據點', continent.settlements, 'town')
  section('練功區', continent.areas, 'area')
  section('入口', continent.entrances, 'exit')
  list.scrollTop = 0
  chart.replaceChildren()
  const view = watchContinent(continent, chart, {
    options: () => ({ here }),
    open: mapId => enter(mapId),
    drawn: () => highlight(selected),
  })
  view.draw()
  return view
}
