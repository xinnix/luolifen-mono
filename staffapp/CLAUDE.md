# luolifen-staff（员工端小程序）CLAUDE.md

cool-uni（uni-app + Vue3 + pinia）员工端小程序。

## 自动生成文件（禁止手动修改）

- `build/cool/eps.json`、`build/cool/eps.d.ts` 由后端 EPS 元数据**自动生成**，禁止手动编辑。
- 生成方式：`vite.config.ts` 中的 `@cool-vue/vite-plugin`（`cool({ type: "app" })`）从后端接口元数据生成；开发时后端 EPS 变更会通过 HMR `eps-update` 事件自动刷新（见 `cool/bootstrap/eps.ts`），构建时重新生成。
- 前端 `service.*` 的类型与请求方法均来源于此。需要新增/调整接口时，**改后端 controller/entity 后重新生成**，不要手改这两个文件。

## 连哪个环境

- 开发（HBuilderX 运行）：`127.0.0.1:8001`。
- 正式：`https://yima.luolifen.cn`，HBuilderX 发行即得。
- 线上测试环境：`https://staging-yima.luolifen.cn`。在项目根目录放一个**不入库**的 `.env.production.local`，两行：
  ```
  VITE_APP_ENV=staging
  VITE_APP_HOST=https://staging-yima.luolifen.cn
  ```
  再用 HBuilderX 发行，得到的就是测试版：接口连测试环境，底部 tabbar 上方有橙色“测试环境 · 非正式数据”标识。发正式版之前把这个文件删掉。
- 测试地址只存在于那个文件里。正式版产物里没有测试地址，测试版产物里也没有生产地址。
- 环境标记在 `config/env.ts`（`isStaging`），地址选择在 `config/prod.ts`，两个变量在 `vite.config.ts` 里做成编译期常量。`config/proxy.ts` 会被 `vite.config.ts` 引入，里面不能写 `import.meta`。
- 测试版只能连测试库，登录凭证与生产不互通。
