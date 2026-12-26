/** 畫成地城樓層（石磚牆、地板與暗角）的地圖。 */
export const underground = new Set(['dungeon', 'foundry', 'crypt', 'vault', 'mine', 'shaft', 'core', 'temple', 'sanctum', 'altar', 'cistern', 'tower-2f', 'tower-3f', 'tower-4f', 'tower-5f', 'tower-6f'])

/** 牆維持不透明、靠剪影看角色的石磚樓層。 */
export const silhouetteFloors = new Set(['crypt', 'vault', 'shaft', 'core', 'temple', 'sanctum', 'altar', 'cistern', 'tower-2f', 'tower-3f', 'tower-4f', 'tower-5f', 'tower-6f'])

/** 地面底圖、牆的配色、陳設清單與色調沿用哪張地圖：廢爐鍛坊比照地城 1F、鏽蝕荒原西岸比照荒原，暗燭迴廊與殘燼聖壇沿用熄燈聖殿，深閘閥室沿用逆潮水道，回燈塔 2F–7F 沿用回燈塔。寫死座標的裝飾仍看地圖自己的 id。 */
export const floorTheme = (id: string) =>
  id === 'foundry' ? 'dungeon' : id === 'wastes-west' ? 'wastes' : id === 'sanctum' || id === 'altar' ? 'temple' : id === 'cistern' ? 'sluice' : id.startsWith('tower-') ? 'tower' : id
