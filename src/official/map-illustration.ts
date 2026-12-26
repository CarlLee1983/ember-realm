import { floorTheme } from '../render/floors'

/** 官網用哪一張地圖插圖：多層地下城未另畫插圖的樓層沿用代表層，荒原西岸有自己的插圖。 */
export const mapArt = (mapId: string) => 'maps/' + (mapId === 'wastes-west' ? 'wastes-west' : floorTheme(mapId))

export const mapIllustration = (mapId: string) => '/illustrations/' + mapArt(mapId) + '.png'
