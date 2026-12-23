# 04: 舊存檔的角色放到哪裡

Type: grilling
Status: open

## Question

格局換掉後，存檔裡留在地城的座標可能落在牆裡。角色、裝備與進度必須保留，只處理位置。放到該層入口、最近的可走格，還是送回據點？

存檔裡帶地圖座標的不只玩家：還有地上物品（`groundItems`）與爐火印記（`resumeEffects.hearthMark`），三者要一起決定。已有先例：聖殿改出口時，`src/core/save.ts` 的 `migrateTempleExit` 把舊座標移一格、沒有升存檔版本。
