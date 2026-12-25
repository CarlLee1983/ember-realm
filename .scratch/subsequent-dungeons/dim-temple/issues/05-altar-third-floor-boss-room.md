# 05: 3F 殘燼聖壇（純深處內殿、傳奇獵物密殿與 14×14 首領聖壇）

**What to build:** 將 `altar` 建造成 72×72 的對稱內殿，配置 4 種純深處精銳與 3 隻深處獵物密殿（將 `harbor-bulwark` 移出 `hunts.ts` 的 `shallow`），對角建 8×8 前室 → 寬 4 長 6 直廊 → 14×14 殘燼聖壇（中間淨空 10 格寬），坐鎮「熄燈大祭司」。

**Blocked by:** 04

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] `src/data/altar-map.ts` 擴建為 72×72（確認已註冊於 `src/data/world.ts` 與 `src/data/zones.ts` 的 `dim-temple.maps`），明確填入 `entrance`，與 2F `sanctum` 上下樓口落腳點安全對齊
- [x] 配置 4 種純深處精銳（`dimlight-knight`、`cinder-giant`、`altar-griffin`、`fallen-gargoyle`），單隻或成對分布且留足戰鬥與走位空間
- [x] 配置 3 隻深處化身獵物（`cinder-titan`、`frost-werewolf`、`harbor-bulwark`）各自獨佔密殿庫房且不擋最短路；同步更新 `src/data/hunts.ts` 座標，並**將 `harbor-bulwark` 移出 `shallow` 集合**（保留 `hunt-cinder-titan` 與全部 `timerId` 不變）
- [x] 對角首領區為 **8×8 前室 → 寬 4 長 6 直廊 → 14×14 殘燼聖壇（中間淨空 10 格寬，足夠躲開半徑 4 的「熄燈長夜」）**，三區皆無一般怪且周圍怪群碰不到；首領 `dimlight-highpriest` 保留 `id: 'temple-boss'`
- [x] 更新 `src/core/expedition.test.ts`（含 `temple`／`sanctum`／`altar` 深度與無孤島檢查）、`src/core/wildlife-content.test.ts`（`altar` 不放淺處怪）、`src/core/hunts.test.ts`（地圖數 21→23、獵物地圖集合含 `sanctum`／`altar`、`cinder-titan` 改查 `altar`）
- [x] 新增 `src/core/altar.test.ts`，驗證無孤島、純深處（含 3 隻獵物）、首領離入口最遠、前室／直廊／聖壇尺寸與淨空 10 格寬、上樓落腳點安全
- [x] `pnpm run build` 與 `pnpm test` 通過

## Comments

- **2026-12-25**：完成 3F `src/data/altar-map.ts`（72×72）並註冊於 `world.ts`／`zones.ts`：
  - 可走格 `2,124`、無孤島；西南上樓口 `(7..8, 60)`（`entrance: { x: 7, y: 62 }`）；上樓口→首領房門口 `82–83` 步。
  - 東北對角首領區：8×8 前室 → 寬 4 長 6 直廊 → 14×14 殘燼聖壇（8 根石柱、中間淨空 10 格寬 140 格）；首領 `dimlight-highpriest`（`id: 'temple-boss'`）位於 `{ x: 63, y: 7 }`，距入口 111 步為全層最遠。
  - 維持 `dimlight-highpriest` 「熄燈長夜」`castMs: 2000`／`radius: 4` 不變，驗證從首領座周圍 4 格與淨空區任意 3 格內皆可於 2 秒內走出半徑 4。
  - 42 隻純深處精銳（單隻或成對，密度 `1,850 / 42 = 44.05` 格／隻，`patrolRadius: 1`，0 crowding），保留 `fallen-gargoyle` 的 `clearLineSpot`。
  - 3 間獨立獵物密殿：`cinder-titan` `(11, 11)`、`frost-werewolf` `(62, 60)`、`harbor-bulwark` `(24, 52)`；已將 `harbor-bulwark` 移出 `hunts.ts` 的 `shallow` 集合。
- 驗證：`pnpm run build`、`src/core/altar.test.ts`（14/14）、`monster-patrol.test.ts`、`hunts.test.ts`、`expedition.test.ts`、`wildlife-content.test.ts`、`veins.test.ts`、`portal-door.test.ts` 全數通過。
