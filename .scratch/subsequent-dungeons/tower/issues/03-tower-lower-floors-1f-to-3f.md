# 03: 回燈塔 1F–3F 逐層收窄格局（`tower`、`tower-2f`、`tower-3f`）

**What to build:** 實作回燈塔下段三層：`1F tower`（`64×64` 露天海霧雙環、北接 `sluice`、西預留乾淨 `dock` 石橋玄關）、`2F tower-2f`（`60×60` 多孔光井與窄橋）、`3F tower-3f`（`56×56` 斷橋與內外環切換），註冊進 `world.ts` 與 `zones.ts`，建立 `tower.test.ts` 驗證三層不變量。

**Blocked by:** 01

**Status:** resolved

規格：[spec.md](../spec.md)

- [x] 重構 `src/data/tower-map.ts`（1F `64×64`）：保留 `tower` id，北端 2 格接 `sluice`；西側邊緣預留乾淨、無主動怪視野且現階段封邊無 portal 的棧橋玄關供未來 `world/continent` 接 `dock`；設明確 `entrance`；4 格寬石砌樓梯核（`#`）嵌 2×1 `stairsDown: true, stairsDirection: 'up'` 通往 `tower-2f`；純淺處以 `beacon-hound` 為主（加少量 `mirror-moth`）
- [x] 新增 `src/data/tower-2f-map.ts`（2F `60×60`）：多孔光井（`O`）＋隔井窄橋，明確 `entrance`；下返 1F（2×3 `stairsDirection: 'down'`）與上往 3F（2×1 `stairsDown: true, stairsDirection: 'up'`）；純淺處以 `mirror-moth` 遠射折光為主＋少量 `beacon-hound`
- [x] 新增 `src/data/tower-3f-map.ts`（3F `56×56`）：斷橋與內外環切換，明確 `entrance`；下返 2F（2×3 `stairsDirection: 'down'`）與上往 4F（2×1 `stairsDown: true, stairsDirection: 'up'`）；純淺處混合 `beacon-hound` 與 `mirror-moth`
- [x] 更新 `src/data/sluice-map.ts` 往 `tower` 的 `portal.arrival`（不動 `sluice` 地形與尺寸）；將 `tower-2f`、`tower-3f` 註冊至 `src/data/world.ts` 與 `src/data/zones.ts`（`tower.maps`）
- [x] 驗證三層各自單層最短路約 60–90 步、無孤島、落腳零驚動、生成點切比雪夫距離 `>= 3`、返程尋路不斜步踩回前一樓層切換點
- [x] 新增 `src/core/tower.test.ts` 涵蓋 1F–3F 結構、雙口預留、上樓口探索旗標與防迴圈斷言

## Comments

- **2026-12-26**：已完成 1F `tower`（64×64, 28 隻, 4dir 72 步）、2F `tower-2f`（60×60, 26 隻, 4dir 86 步）、3F `tower-3f`（56×56, 26 隻, 4dir 73 步），`tower.test.ts` 7/7 全數通過。

## Notes

- 本票尚未拆出 `tower-4f`～`tower-top` 時，可視需要暫留 `tower-3f` 封頂或與工單 04、05 連續推進後一起通過全量 `world`／`zones-content.test.ts`。
- 1F 樓梯核需確保背後兩格為實牆 `#`，以利工單 08 接入嵌牆石階。
