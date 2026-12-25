# 09: 3F 熔核石磚、剪影、首領拱門與三層嵌牆樓口

**What to build:** 將 3F `core` 升級為玄武岩石磚＋青銅爐線＋牆後剪影外觀並掛上首領房石拱門，同時為三層裝上嵌進斜牆的上下樓口。

**Blocked by:** 02、03、04、05

**Status:** needs-triage

規格：[spec.md](../spec.md)

- [ ] `src/render/floors.ts` 的 `silhouetteFloors` 加入 `'core'`（與 `shaft` 石磚區連動）
- [ ] 3F 首領鍛廳入口裝上石拱門（複用 `src/render/boss-arch.ts` 或熔核配色變體）
- [ ] 1F、2F、3F 上下樓口改用嵌牆石階與拱門（複用 `src/render/stairwell.ts` 與 `src/data/stairwell-art.ts`）
- [ ] `brick-scan.test.ts`、`stairwell.test.ts`、`boss-arch.test.ts` 與相關 E2E 通過
