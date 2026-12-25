import { isWalkable, portalAt, type Portal, type Tile } from './map'
import { withinReach } from './movement'
import { chebyshev } from './sight'
import { isRevealed } from './stairs'
import type { TrainingZone } from '../data/zones'
import { mapOf, type MapId, type World } from './world'
import { localZoneAt } from './zones'

export interface RouteQuery {
  readonly from: { readonly mapId: MapId; readonly at: Tile }
  /** at 省略時以走進這張圖為終點；at 是 NPC 所在格時，走到能和它互動的相鄰格。 */
  readonly to: { readonly mapId: MapId; readonly at?: Tile }
  readonly level: number
  /** 給了就不走還沒找到的下樓口（除非它就是終點）；平衡機器人不給。 */
  readonly foundStairs?: readonly string[]
}

/** 路線上踏到的一格，座標是那張圖的當地座標。 */
export interface RouteStep {
  readonly mapId: MapId
  readonly at: Tile
}

/** 路線上要走到的一個場景切換點，座標都是各圖的當地座標。 */
export interface RouteLeg extends Portal {
  readonly mapId: MapId
}

export interface Route {
  /** 依序要走到的切換點；起點已經在目的地圖上、不必換圖時是空的。 */
  readonly legs: readonly RouteLeg[]
  /** 依序踏到的格子，不含起點；相鄰戶外圖的接道逐格補齊，只有換場景那一步不相鄰。 */
  readonly tiles: readonly RouteStep[]
  readonly steps: number
  /** 不得不穿過的越級練功區（等級段下限高於角色等級），依經過順序。 */
  readonly crossed: readonly TrainingZone[]
}

/** 走訪過的一格；previous 只有起點沒有。 */
interface Spot {
  readonly mapId: MapId
  readonly at: Tile
  readonly previous?: Spot
}

interface Node extends Spot {
  /** 到這裡為止踏過的越級格數。 */
  readonly over: number
  readonly steps: number
  /** 這一格所在的越級練功區。 */
  readonly zone?: TrainingZone
  readonly previous?: Node
  /** 走到這一格用掉的切換點；一般走路沒有。 */
  readonly leg?: RouteLeg
}

const directions = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const

/**
 * 相鄰戶外圖的成對切換點跨界時還要走的步數（踩到對面的回程切換點、再到落腳點）；換場景的切換點是瞬間的。
 * 依大陸擺放位置算而不看有沒有拼成共用地形，兩種世界的步數才一致。
 */
function crossingSteps(world: World, mapId: MapId, portal: Portal): number {
  const from = world.outdoors?.[mapId]
  const to = world.outdoors?.[portal.to]
  if (!from || !to) return 0
  return chebyshev({ x: from.x + portal.at.x, y: from.y + portal.at.y }, { x: to.x + portal.arrival.x, y: to.y + portal.arrival.y })
}

/**
 * 目的地本身所在的區。換場景的切換點只是門口不是目的地：引路到門口走的要和「到門後目的地」那條路的前段相同。
 * 沒指定落點時，整張圖只屬於一區才算得出來；分屬兩區的圖由走進去的那一格決定。
 */
function destinationZone(world: World, { mapId, at }: RouteQuery['to']): TrainingZone | undefined {
  if (at) {
    const door = portalAt(mapOf(world, mapId), at)
    if (door && !(world.outdoors?.[mapId] && world.outdoors[door.to])) return undefined
    return localZoneAt(world, mapId, at)
  }
  const [only, ...others] = world.zones.filter(zone => zone.maps.some(entry => entry.mapId === mapId))
  return others.length ? undefined : only
}

/** 一張圖上的找路狀態；每次查詢各建一份，格子用 y * width + x 編號。 */
function areaOf(world: World, mapId: MapId, avoided: (zone: TrainingZone) => boolean, { to, foundStairs }: RouteQuery) {
  const map = mapOf(world, mapId)
  const index = ({ x, y }: Tile) => y * map.width + x
  // 指定某一格切換點當終點時，整個樓口當一般地面，和尋路的入口處理一致：靠牆那幾格要穿過旁邊的格子才到得了。
  const gate = to.mapId === mapId && to.at ? portalAt(map, to.at) : undefined
  const chosen = (portal: Portal) => gate !== undefined && portal.to === gate.to && portal.arrival.x === gate.arrival.x && portal.arrival.y === gate.arrival.y
  const hidden = foundStairs ? map.portals.filter(portal => !isRevealed(portal, foundStairs, mapId) && !chosen(portal)) : []
  const blocked = new Set([...map.npcs, ...hidden].map(entry => index(entry.at)))
  return {
    mapId,
    index,
    passable: (tile: Tile) => isWalkable(map, tile) && !blocked.has(index(tile)),
    portals: new Map(map.portals.filter(portal => !chosen(portal)).map(portal => [index(portal.at), portal])),
    /** 整張圖沒有要避開的區時不必逐格查（平衡模擬大量呼叫，查區是主要成本）。 */
    risky: world.zones.some(zone => avoided(zone) && zone.maps.some(entry => entry.mapId === mapId)),
    zones: new Map<number, TrainingZone | undefined>(),
    best: new Map<number, Node>(),
    seen: new Set<number>(),
  }
}

/**
 * 不越級又走路步數最短的路：八方向、不切牆角，和遊戲尋路一致。避不開越級區時，先讓經過的越級區裡最高的等級段下限最低，
 * 再取越級格數最少、同數取步數最短的。走不到是 null。
 */
export function findRoute(world: World, query: RouteQuery): Route | null {
  const { from, to, level } = query
  const target = mapOf(world, to.mapId)
  const npc = to.at && target.npcs.find(other => other.at.x === to.at!.x && other.at.y === to.at!.y)
  const arrived = ({ mapId, at }: Spot) => mapId === to.mapId &&
    (!to.at || (npc ? withinReach(target, at, npc.at) : at.x === to.at.x && at.y === to.at.y))
  const exempt = [localZoneAt(world, from.mapId, from.at), destinationZone(world, to)]
  const avoided = (zone: TrainingZone) => zone.levels.from > level && !exempt.includes(zone)
  const areas = new Map<MapId, ReturnType<typeof areaOf>>()
  const areaFor = (mapId: MapId) => {
    const area = areas.get(mapId) ?? areaOf(world, mapId, avoided, query)
    areas.set(mapId, area)
    return area
  }
  const overZone = (area: ReturnType<typeof areaOf>, at: Tile) => {
    if (!area.risky) return undefined
    const key = area.index(at)
    if (!area.zones.has(key)) {
      const zone = localZoneAt(world, area.mapId, at)
      area.zones.set(key, zone && avoided(zone) ? zone : undefined)
    }
    return area.zones.get(key)
  }
  /** node 一步能到的每一格交給 step，找路與連通掃描共用這份走法。 */
  const expand = <From extends Spot>(node: From,
    step: (from: From, mapId: MapId, at: Tile, steps: number, tiles: number, leg?: RouteLeg) => void) => {
    const { mapId, at } = node
    const area = areaFor(mapId)
    const portal = area.portals.get(area.index(at))
    if (portal) {
      const crossing = crossingSteps(world, mapId, portal)
      // 換場景只踏到落腳點一格；戶外接道踏過的格子都在對面。
      step(node, portal.to, portal.arrival, crossing, Math.max(1, crossing), { mapId, ...portal })
      // 踩上切換點就換圖，不能穿過它；只有起點本來就站在上面時還能走開。
      if (node.previous) return
    }
    for (const [dx, dy] of directions) {
      const next = { x: at.x + dx, y: at.y + dy }
      if (!area.passable(next) || !area.passable({ x: next.x, y: at.y }) || !area.passable({ x: at.x, y: next.y })) continue
      step(node, mapId, next, 1, 1)
    }
  }
  /** 找一條路，下限高於 limit 的越級區當作不可走。 */
  const search = (limit: number): Node | null => {
    for (const area of areas.values()) area.best.clear()
    /** 依越級格數、再依步數分桶的待走清單：兩者每次只加 0 到數步，不必用堆積。 */
    const queue: Node[][][] = []
    /** tiles 是走這一段踏過的格數。 */
    const visit = (previous: Node, mapId: MapId, at: Tile, steps: number, tiles: number, leg?: RouteLeg) => {
      const area = areaFor(mapId)
      const key = area.index(at)
      const zone = overZone(area, at)
      if (zone && zone.levels.from > limit) return
      const over = previous.over + (zone ? tiles : 0)
      const total = previous.steps + steps
      const known = area.best.get(key)
      if (known && (known.over < over || (known.over === over && known.steps <= total))) return
      const node = { mapId, at, over, steps: total, zone, previous, leg }
      area.best.set(key, node)
      ;((queue[over] ??= [])[total] ??= []).push(node)
    }
    const start: Node = { ...from, over: 0, steps: 0 }
    areaFor(from.mapId).best.set(areaFor(from.mapId).index(from.at), start)
    queue[0] = [[start]]
    for (let over = 0; over < queue.length; over += 1) {
      const layer = queue[over] ?? []
      for (let steps = 0; steps < layer.length; steps += 1) {
        for (const node of layer[steps] ?? []) {
          const area = areaFor(node.mapId)
          if (area.best.get(area.index(node.at)) !== node) continue
          if (arrived(node)) return node
          expand(node, visit)
        }
      }
    }
    return null
  }
  /**
   * 走得到目的地的最低下限：只看連不連得到，由低到高分批放行擋下的格子，沿用同一份已走訪格子，整張圖最多走一遍。走不到是 null。
   */
  const lowestLimit = (): number | null => {
    const limits = [level, ...new Set(world.zones.filter(avoided).map(zone => zone.levels.from).sort((a, b) => a - b))]
    const waiting = new Map(limits.map(limit => [limit, [] as Spot[]]))
    let open = level
    const reach = (previous: Spot | undefined, mapId: MapId, at: Tile) => {
      const area = areaFor(mapId)
      const key = area.index(at)
      if (area.seen.has(key)) return
      area.seen.add(key)
      waiting.get(Math.max(open, overZone(area, at)?.levels.from ?? level))!.push({ mapId, at, previous })
    }
    reach(undefined, from.mapId, from.at)
    for (const limit of limits) {
      open = limit
      // 掃描中放行的格子接在同一批後面，迴圈會一起走到。
      for (const node of waiting.get(limit)!) {
        if (arrived(node)) return limit
        expand(node, reach)
      }
    }
    return null
  }
  // 最高下限會被路的後段蓋過，不能併進逐格比較的成本（前段較差的走法可能整體最好），所以只放行到走得到的最低下限。
  // 第一輪完全避開，避得開的查詢到這裡就結束。
  const clear = search(level)
  if (clear) return routeTo(world, clear)
  const limit = lowestLimit()
  const forced = limit === null ? null : search(limit)
  return forced && routeTo(world, forced)
}

/** 從 previous 走到 node 踏到的格子；戶外接道一步跨好幾格，中間的格子都在對面那張圖。 */
function tilesInto(world: World, { mapId, at, previous, leg }: Node & { readonly previous: Node }): readonly RouteStep[] {
  const from = world.outdoors?.[previous.mapId]
  const to = world.outdoors?.[mapId]
  const tiles: RouteStep[] = [{ mapId, at }]
  if (!leg || !from || !to) return tiles
  let between = { x: from.x + previous.at.x - to.x, y: from.y + previous.at.y - to.y }
  const passed: RouteStep[] = []
  while (chebyshev(between, at) > 1) {
    between = { x: between.x + Math.sign(at.x - between.x), y: between.y + Math.sign(at.y - between.y) }
    passed.push({ mapId, at: between })
  }
  return [...passed, ...tiles]
}

function routeTo(world: World, goal: Node): Route {
  const legs: RouteLeg[] = []
  const zones: TrainingZone[] = []
  const tiles: (readonly RouteStep[])[] = []
  for (let node: Node | undefined = goal; node; node = node.previous) {
    if (node.leg) legs.unshift(node.leg)
    if (node.zone) zones.unshift(node.zone)
    if (node.previous) tiles.push(tilesInto(world, { ...node, previous: node.previous }))
  }
  return { legs, tiles: tiles.reverse().flat(), steps: goal.steps, crossed: [...new Set(zones)] }
}
