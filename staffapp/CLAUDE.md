# luolifen-staff（员工端小程序）CLAUDE.md

cool-uni（uni-app + Vue3 + pinia）员工端小程序。

## 自动生成文件（禁止手动修改）

- `build/cool/eps.json`、`build/cool/eps.d.ts` 由后端 EPS 元数据**自动生成**，禁止手动编辑。
- 生成方式：`vite.config.ts` 中的 `@cool-vue/vite-plugin`（`cool({ type: "app" })`）从后端接口元数据生成；开发时后端 EPS 变更会通过 HMR `eps-update` 事件自动刷新（见 `cool/bootstrap/eps.ts`），构建时重新生成。
- 前端 `service.*` 的类型与请求方法均来源于此。需要新增/调整接口时，**改后端 controller/entity 后重新生成**，不要手改这两个文件。
