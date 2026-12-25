import { tileOf, type Tile } from './core/map'
import { continentMapAt, levelText, type Continent, type Levels } from './continent'
import { continentSvg } from './continent-chart'
import './continent.css'

export const continentLegend = '<span class="key-self">▲ 自己</span><span class="key-town">據點</span><span class="key-road">官道</span>'
  + '<span class="key-trail">小徑</span><span class="key-door">入口</span><span class="key-sea">航線</span>'

interface PageParts {
  readonly chart: HTMLElement
  readonly list: HTMLElement
  readonly here?: Tile
  readonly enter: (mapId: string) => void
}

/** 大陸頁的圖與右側清單。draw 依圖表區現在的大小重畫；離開這一頁時呼叫 dispose。 */
export function mountContinent(continent: Continent, { chart, list, here, enter }: PageParts) {
  let drawn = ''
  let selected: string | undefined
  const highlight = (name?: string) => {
    selected = name
    chart.querySelectorAll<SVGElement>('[data-place]').forEach(node => node.classList.toggle('selected', node.dataset.place === name))
  }
  function draw() {
    const { clientWidth: width, clientHeight: height } = chart
    const size = width + '×' + height
    if (!width || !height || size === drawn) return
    drawn = size
    chart.innerHTML = continentSvg(continent, { width, height, here })
    const svg = chart.querySelector('svg')!
    const ground = svg.querySelector<SVGGElement>('.continent-map')!
    const mapAt = (event: MouseEvent) => (event.target as Element).closest<SVGElement>('[data-map]')?.dataset.map
      ?? continentMapAt(continent, tileOf(new DOMPoint(event.clientX, event.clientY).matrixTransform(ground.getScreenCTM()!.inverse())))
    svg.onclick = event => {
      const id = mapAt(event)
      if (id) enter(id)
    }
    svg.onpointermove = event => { svg.style.cursor = mapAt(event) ? 'pointer' : 'default' }
    highlight(selected)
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
  const observer = new ResizeObserver(draw)
  observer.observe(chart)
  draw()
  return { draw, dispose: () => observer.disconnect() }
}
