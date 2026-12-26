# 04: 深閘閥室 2F 環廊與首領閥廳（64×64）

**What to build:** 新增 `src/data/cistern-map.ts`（`64×64`）並註冊至 `world.ts` 與 `zones.ts`，打造雙線內渠環廊與東北對角首領閥廳（`8×8 前室 → 寬 4 長 6 直廊 → 石拱門 → 14×14 閥廳`），安置深處 2 種怪（`>= 12` 隻）與首領 `valve-colossus`（`sluice-boss`）。

**Blocked by:** 01, 03

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 新增 `src/data/cistern-map.ts`（`64×64`，全石磚 `#`＋認路大型物件 `%`，不埋 `~` 水格）與明確 `entrance`
- [x] 西南／南側 2 格寬上樓口（`up>sluice`）北側靠直牆，連通至少兩條獨立環廊路線（75–90 步抵達前室，死路 10 秒內回岔路）
- [x] 東北對角 `8×8` 前室 → 寬 4 長 6 直廊 → 石拱門開口 → `14×14` 首領閥廳（中間淨空至少 10 格寬，足夠躲避半徑 3 的「閘心噴流」），鋪 2 格寬 `road` 接至首領前
- [x] 只放純深處 2 種怪（`tide-caller`、`gear-guard`，總數 `>= 12` 隻）與首領 `valve-colossus`（`sluice-boss` 重生計時 id 不變）；首領離上樓口最遠，前室／直廊／閥廳零一般怪
- [x] 註冊至 `src/data/world.ts`、`src/data/zones.ts`（`sluice.maps` 附加 `{ mapId: 'cistern' }`）；新增 `src/core/cistern.test.ts` 並更新 `expedition.test.ts`、`town.test.ts`、`overland.test.ts`、`overland-travel.test.ts`、`wildlife-content.test.ts`

## Comments

- **2026-12-25**：完成 2F `cistern`（深閘閥室，`64×64`，1,890 可走格、無水格）：西南雙格上樓口 → 雙線內渠環廊（4 向/8 向 `87`/`78` 步達首領房門口，截斷任一主線仍連通）→ 東北 `8×8` 前室 → 寬 4 長 6 直廊 → 石拱門 → `14×14` 淨空 10 格閥廳。配置 27 隻純深處怪與首領 `valve-colossus`（`sluice-boss`，距離 `96` 嚴格最遠，半徑 3 前搖 2 秒「閘心噴流」皆可閃避）。`cistern.test.ts`、`expedition.test.ts`、`hunts.test.ts`、`wildlife-content.test.ts` 全數通過。
