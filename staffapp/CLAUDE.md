# luolifen-staff（员工端小程序）CLAUDE.md

cool-uni（uni-app + Vue3 + pinia）员工端小程序。

## 命令行编译（不再依赖 HBuilderX）

```bash
cd staffapp/
pnpm dev              # H5 开发（watch）
pnpm dev:mp-weixin    # 微信小程序开发（watch）→ dist/dev/mp-weixin
pnpm build            # H5 发行 → dist/build/h5
pnpm build:mp-weixin  # 微信小程序发行 → dist/build/mp-weixin，用微信开发者工具导入上传
```

- 编译器版本锁定与美丽俱乐部 `apps/miniapp` 一致（`@dcloudio/* 3.0.0-5000520260324001` + Vite 5.2.8 + Vue 3.4.21）。
- 源码保持 HBuilderX 目录布局（根目录 `pages.json`/`manifest.json`），通过 `UNI_INPUT_DIR=$(pwd)` 原地编译，未挪进 `src/`。
- **装完依赖后不要再用 HBuilderX 运行/发行本项目**：HBuilderX 会注入自带的 `@dcloudio/vite-plugin-uni`，与项目内安装的版本冲突。两端统一：命令行编译 + 微信开发者工具。
- `userapp/` 仍是 HBuilderX 项目，不受影响。
- 1204 演示层默认关闭：今天、任务、营销、资讯、工具页走真接口或「即将上线」空态。要看演示页，用 `VITE_STAFF_MOCK=1 pnpm dev:mp-weixin`（或同样带变量执行 `pnpm build:mp-weixin`）；`__MOCK__` 是编译期常量，产线包不会加载 `/@/mock/store`、角色切换和演示数据。

## 自动生成文件（禁止手动修改）

- `build/cool/eps.json`、`build/cool/eps.d.ts` 由后端 EPS 元数据**自动生成**，禁止手动编辑。
- 生成方式：`vite.config.ts` 中的 `@cool-vue/vite-plugin`（`cool({ type: "app" })`）从后端接口元数据生成；**无论 dev 还是 build，EPS 统一从 `http://127.0.0.1:8082/app/base/comm/eps` 拉取**（`config/proxy.ts` 里刻意保留的注释行是插件正则的锚点，删了会拉不到）；本地后端未启动时自动回退用仓库内已提交的 `build/cool/eps.json`。拉取成功会回写这两个文件——**改过后端接口后编译一次，把刷新的 eps 文件随代码一起 commit**（与 `admin/` 约定一致），否则别人/CI 构建的产物接口是旧的。
- 前端 `service.*` 的类型与请求方法均来源于此。需要新增/调整接口时，**改后端 controller/entity 后重新生成**，不要手改这两个文件。
- 已知噪音：后端 `/open/mall/code/claim.get` 路由名带点，生成的 `claim.get(...)` 类型签名非法，prettier 格式化 `eps.d.ts` 会报红字 `Failed to format`——**不阻断编译**，`eps.json` 与运行时产物不受影响。

## 连哪个环境

- 开发：`pnpm dev:mp-weixin` 后连 `127.0.0.1:8082`。
- 正式：`https://yima.classmaster.cn`，`pnpm build:mp-weixin` 即得。
- 线上测试环境：`https://staging-yima.luolifen.cn`。在项目根目录放一个**不入库**的 `.env.production.local`，两行：
  ```
  VITE_APP_ENV=staging
  VITE_APP_HOST=https://staging-yima.luolifen.cn
  ```
  再 `pnpm build:mp-weixin`，得到的就是测试版：接口连测试环境，底部 tabbar 上方有橙色“测试环境 · 非正式数据”标识。发正式版之前把这个文件删掉。
- 测试地址只存在于那个文件里。正式版产物里没有测试地址，测试版产物里也没有生产地址。
- 环境标记在 `config/env.ts`（`isStaging`），地址选择在 `config/prod.ts`，两个变量在 `vite.config.ts` 里做成编译期常量。`config/proxy.ts` 会被 `vite.config.ts` 引入，里面不能写 `import.meta`。
- 测试版只能连测试库，登录凭证与生产不互通。
