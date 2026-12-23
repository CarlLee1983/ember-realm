# 08: 小地圖全開或走過才顯示

Type: grilling
Status: open
Blocked by: 06

## Question

小地圖維持整張顯示，還是走過才顯示？走過才顯示時，要不要記進存檔、每個角色分開或共用、只用在地城還是所有地圖、下樓口要不要先標出來？

用 1F 白模實際走過再決定。現況：`src/render/overlay/minimap.ts` 顯示附近全部地形與出口。記進存檔會動到存檔結構。
