import { attackMs, contactMs, releaseMs } from './frame-clock'

type Attack = 'melee' | 'arrow' | 'spell'
type Appearance = {id:string; weapon:string|null; shield:boolean; ember:boolean}

const backViews = new Set(['knell-knight','aurora-archer','wind-duelist','harbor-bulwark'])

function classSheet(id:string, look?:Appearance) {
  if (!look) return id
  if (!look.weapon) return look.id === 'warden' && look.shield ? id + '-fist-shield' : id + '-fist'
  if (look.id === 'warden') {
    if (look.ember) return look.shield ? id + '-ember' : id + '-ember-bare'
    if (look.weapon === 'two-handed-blade') return id + '-two-handed-blade'
    if (look.weapon === 'blunt') return look.shield ? id + '-blunt' : id + '-blunt-bare'
    return look.shield ? id : id + '-sword-bare'
  }
  if (look.weapon === 'one-handed-blade') return id + '-sword'
  if (look.id === 'lampbearer' && look.weapon === 'blunt') return id + '-blunt'
  return id
}

/** 每個身分取自己的全身圖集，變身期間不沿用原職業的裝備圖。 */
export function fullFrameKey(restTexture:string, appearance?:Appearance, _kind?:Attack, rear = false) {
  const match = /^illustrations\/(classes|forms|monsters|companions|npcs)\/([a-z0-9-]+)$/.exec(restTexture)
  const ember = /^illustrations\/poses\/(hero|battle)-ember(-female)?$/.exec(restTexture)
  if (!match && !ember) return undefined
  const group = ember ? 'classes' : match![1]
  const id = ember ? 'warden' + (ember[2] ?? '') : match![2]
  const key = ember ? id + (appearance && !appearance.shield ? '-ember-bare' : '-ember')
    : group === 'classes' ? classSheet(id, appearance) : id
  const back = rear && (group === 'classes' || (group === 'forms' && backViews.has(key)))
  return 'frames/' + group + '/' + key + (back ? '-rear' : '')
}

const strides:Readonly<Record<string,number>> = {crawl:1.8, hop:1.6, wing:2.4, run:2.4, stomp:2.4, float:2.6}

/** 上兩排按格距換步，下兩排從待機到收勢。命中與放弦共用戰鬥的時鐘。 */
export function fullFrameIndex(gait:string, walked:number, elapsed?:number, kind:Attack = 'melee', reduced = false) {
  if (elapsed === undefined || elapsed < 0 || elapsed >= attackMs) {
    if (reduced || walked <= 0) return 8
    return Math.floor(walked * 8 / (strides[gait] ?? 2)) % 8
  }
  if (reduced) return 13
  const hit = kind === 'melee' ? contactMs : releaseMs
  if (elapsed >= hit + 124) return 15
  if (elapsed >= hit + 76) return 14
  if (elapsed >= hit) return 13
  if (elapsed >= hit - 40) return 12
  if (elapsed >= hit - 78) return 11
  return elapsed >= 55 ? 10 : elapsed >= 25 ? 9 : 8
}

export function fullFrameRegion(sheet:{width:number;height:number}, index:number) {
  const width = sheet.width / 4, height = sheet.height / 4
  return {x:(index%4)*width, y:Math.floor(index/4)*height, width, height, originX:width/2, originY:height*7/8}
}

// 只載入場上出現的角色。相同種類共用圖集，角色畫布各自保存最後一幀。
interface Entry {
  retryable?: boolean
  retryAfter?: number
  image?: HTMLImageElement & {sourceSheet?: string}
  reaction?: HTMLImageElement & {sourceSheet: string}
  loadingReaction?: boolean
  reactionRetryAfter?: number
  ready: Promise<void>
}
const sheets = new Map<string,Entry>()
const failures = new Set<string>()
let roster: ReadonlySet<string> = new Set()
// 場上圖集另計。換裝和前一張地圖的快取按 RGBA 解碼大小淘汰，首領佔四倍。
const spareBytes = 64 * 1024 * 1024

function decodedBytes(entry:Entry) {
  const size = (image?:HTMLImageElement) => image ? image.naturalWidth * image.naturalHeight * 4 : 0
  return size(entry.image) + size(entry.reaction)
}

function trimSheets() {
  let remaining = spareBytes
  for (const [key, entry] of [...sheets].reverse()) {
    if (roster.has(key)) continue
    const bytes = decodedBytes(entry)
    if (bytes <= remaining) remaining -= bytes
    // 升級中的備援圖也計入上限，保留進行中的請求供重返時共用。
    else if (entry.retryable === undefined) entry.image = entry.reaction = undefined
    else sheets.delete(key)
  }
}

export function warmFrameRoster(keys:ReadonlySet<string>, preparing:boolean) {
  const previous = roster
  roster = keys
  trimSheets()
  if (typeof Image === 'undefined') return Promise.resolve()

  // 首次重返立即重試。同一失敗圖集在邊界來回移動時，每秒最多再試一輪。
  const now = performance.now()
  const active = preparing ? keys : [...keys].filter(key =>
    !previous.has(key) && now >= (sheets.get(key)?.retryAfter ?? 0)
  )
  const ready = warmFullFrames(active,true)
  // 不阻塞開場，也不替圖鑑或居民載入受擊圖。
  for (const key of active) {
    const entry = sheets.get(key)
    if (entry && !entry.reaction && !entry.loadingReaction && now >= (entry.reactionRetryAfter ?? 0) &&
        /^frames\/(classes|forms|monsters|companions)\//.test(key)) {
      entry.loadingReaction = true
      void readSheet('reactions/' + key.slice(7)).then(image => {
        entry.reaction = image
        entry.reactionRetryAfter = image ? undefined : performance.now() + 1000
        entry.loadingReaction = false
        trimSheets()
      })
    }
  }
  return ready
}

async function readSheet(key:string) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const image = new Image()
      image.src = import.meta.env.BASE_URL + key + '.png'
      await image.decode()
      if (image.naturalWidth) return Object.assign(image, {sourceSheet:key})
    } catch { /* 首次解碼失敗時，用新的 Image 重試一次。 */ }
  }
}

async function decode(key:string, entry:Entry) {
  const hd = await readSheet(key.replace(/^frames\//,'frames-hd/'))
  entry.image = hd ?? entry.image ?? await readSheet(key)
  entry.retryable = !hd
  if (entry.image) {
    failures.delete(key)
    trimSheets()
    return
  }
  failures.add(key)
}

function request(key:string, retryFailed=false) {
  let entry = sheets.get(key)
  sheets.delete(key)
  if (!entry || (retryFailed && entry.retryable)) {
    if (entry) {
      entry.retryAfter = performance.now() + 1000
      entry.retryable = undefined
    } else entry = {ready:Promise.resolve()}
    entry.ready = decode(key,entry)
  }
  sheets.set(key,entry)
  return entry
}

export function reactionImage(key:string) {
  return sheets.get(key)?.reaction
}

export function fullFrameImage(key:string) {
  return typeof Image === 'undefined' ? undefined : request(key).image
}

export async function warmFullFrames(keys:Iterable<string>, retryFailed=false) {
  if (typeof Image === 'undefined') return
  await Promise.all(Array.from(new Set(keys),key=>request(key,retryFailed).ready))
}

export function fullFrameFailures() {
  return [...failures]
}

/** 只在檢查時統計。bytes 依解碼後 RGBA 估算，包含可淘汰的部分。 */
export function frameStats() {
  let loaded = 0, pending = 0, bytes = 0, spareBytes = 0
  for (const [key, entry] of sheets) {
    if (entry.retryable === undefined) pending++
    if (entry.loadingReaction) pending++
    if (entry.image) loaded++
    const size = decodedBytes(entry)
    bytes += size
    if (!roster.has(key)) spareBytes += size
  }
  return { roster: roster.size, loaded, pending, bytes, spareBytes }
}
