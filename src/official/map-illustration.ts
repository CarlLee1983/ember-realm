/** 官網用哪一張地圖插圖：廢爐鍛坊沒有自己的圖，沿用地城的。 */
export const mapArt = (mapId: string) => 'maps/' + (mapId === 'foundry' ? 'dungeon' : mapId)

export const mapIllustration = (mapId: string) => '/illustrations/' + mapArt(mapId) + '.png'
