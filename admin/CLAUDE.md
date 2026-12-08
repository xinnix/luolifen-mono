# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository (罗丽芬管理后台).

前端管理后台：Vue 3 + Vite + Element Plus + Cool-Vue (`cl-crud` 组件体系)。Monorepo 层面的本地环境、移动端、业务领域约定见根目录 `../CLAUDE.md`。

## Commands

```bash
pnpm dev              # vite dev，端口 9002
pnpm build            # 生产构建（vite build）
pnpm build-demo       # demo 模式构建
pnpm build-static     # static 模式构建（hash 路由）
pnpm type-check       # vue-tsc --build --force
pnpm lint             # eslint . --fix
pnpm format           # prettier --write src/
```

- 开发代理在 `src/config/proxy.ts`：`/dev/*` → `http://127.0.0.1:8082`（本机后端），`/prod/*` → `https://yima.luolifen.cn`。顶部 `value = 'dev'` 切换使用哪组代理。

## Architecture

- **启动链路**：`src/main.ts` → `bootstrap(app)`（来自 `src/cool`），负责注册路由、pinia store、EPS 服务、插件。
- **模块**：业务域在 `src/modules/<name>/` 下，结构松散约定：
  - `views/` — 页面级 `.vue` 组件（一个页面一个文件，同 id 命名 views 内其它相关文件）
  - `components/` — 模块内复用的组件
  - `composables/`、`hooks/`、`store/` — 可选
  - `config.ts` — 可选；仅用于**手动声明补充路由**，如详情页 `/dealer/detail/:id`
  - 主菜单路由由后端 `menu.json` 的 `viewPath: "modules/<name>/views/<file>.vue"` 生成（权限驱动），**不需要**在前端手动注册。
- **service 层（EPS 自动生成）**：接口基于后端 EPS 元数据自动生成，直接在视图里调用：
  ```ts
  import { useCool } from '/@/cool';
  const { service } = useCool();

  await service.dealer.dealer.list(params);       // 模块.实体.方法
  await service.dealer.dealer.info({ id });       // 详情
  service.dealer.dealer._permission.add           // 当前账号是否有按钮权限
  ```
  需要自定义路径/服务实例时用 `new BaseService('模块/路径')` 显式创建（见 `dealer/views/dealerDetail.vue`）。
- **CRUD 页面骨架**（`cl-crud` 家族，参考 `.cursor/rules/admin/*.mdc` 的 crud/table/form/adv-search/upsert/search）：
  ```ts
  import { useCrud, useTable, useSearch } from '@cool-vue/crud';
  ```
  - 模板块：`<cl-crud>` → `<cl-row>`（内含 `cl-refresh-btn` / `cl-add-btn` / `cl-multi-delete-btn` / `cl-filter` / `cl-search` / `cl-export-btn` / `cl-import-btn` / `cl-flex1`）→ `<cl-table>`（列模板 `<template #column-xxx="{ scope }">`）→ `<cl-pagination>`。
  - `useTable({ service, ... })` 接管数据；显式刷新 `Crud.value?.refresh()`。
  - 字典下拉用 `dict.get('<dictKey>')`（`useDic`）。
- **多语言**：文案用 `t('xxx')`（vue-i18n）；演示模式在 vite 里以 `mode == "demo"` 判断。

## 业务约定（易踩坑）

- **总部判定**：`dealerId == 1` 或 `dealer.level === 0`，不要用 `username === 'admin'`（总部有多种角色管理员）。
- **产品 + 品牌**：产品用 `catNumber` 查询（`productno` 已弃用）；`dealer.dealer.brandIds` / 登录返回的 `user.brandIds` 后端是 `simple-array` 返回 **`string[]`**，与品牌 id（number）比较前必须 `parseInt` —— 复用 `src/modules/inventory/components/OutboundPanel.vue` 的 `parseBrandIds()`，不要手写解析。
- **大树/长列表用懒加载**：经销商树 `dealerForAdmin.vue` 用 el-table `lazy + load` 分层加载 + `:key="tableId"` 在切换品牌/搜索时重建表格清缓存；出库面板经销商选择器用 `el-tree-select` 懒加载（不支持 `render-value`，用 `:cache-data`）。不要一次性 `list()` 全量门店。
- 码销毁、拆包（`packStatus=2`）等码业务状态，见根 CLAUDE.md「Business Domain Conventions」。