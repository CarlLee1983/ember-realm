# 03: 逆潮水道 1F 開放水域迷宮（80×80）

**What to build:** 將 `src/data/sluice-map.ts` 擴建為 `80×80` 的開放水域＋銅邊支渠＋石砌水閘屋迷宮，保留南北雙欄外部接點（`dock`／`tower`），新增通往 2F `cistern` 的 2×3 嵌牆 `stairsDown` 下樓口，僅放淺處 2 種怪群（`moss-lizard`、`whistle-conch`）。

**Blocked by:** 01

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 設計 `80×80` `sluice` 地形：寬 4–6 主堤道（中間鋪 2 格 `road`）貫通 `dock` 與 `tower`、東西兩側分流渠平台與閘台（`floodgate` 3×3 `ruin`）、下樓口北側 4 格寬石砌水閘屋實牆（`#`）
- [x] 配置 2×3 `stairsDown: true` 下樓口通往 `cistern`；更新 `dock-map.ts` 與 `tower-map.ts` 的 `portal.arrival`（不動戶外地形與尺寸）
- [x] 僅放淺處 2 種怪（`moss-lizard`、`whistle-conch`），每群 2–3 隻且兩兩切比雪夫距離 `>= 3`；主堤道全程避開主動怪視野（`> 2` 格），往 2F 下樓口過路點同時鎖定 `<= 2`，所有出入口與落腳點零驚動
- [x] 移除 `sluice` 上的首領 `valve-colossus`（改於工單 04 移至 2F `cistern`）
- [x] 新增 `src/core/sluice.test.ts` 並更新 `src/core/coast-travel.test.ts` 舊硬編碼路線與 `src/core/overland.test.ts`

## Comments

- **2026-12-25**：完成 1F `sluice`（`80×80`）擴建：寬 6 主堤道（`x=37..42`，`x=39..40` 鋪石路，北→南 `78` 步）、東西側分流渠平台與 4 座 3×3 `floodgate`、東南水閘屋 4 格寬實牆 `#` 嵌入 2×3 `stairsDown: true` 下樓口通往 `cistern`（`north→2F landing` `80` 步 8 向 / `84` 步 4 向，零驚動）、34 隻淺處怪（全圖單格同時主動鎖定上限 `2`）。`sluice.test.ts`、`coast-travel.test.ts` 全數通過。
