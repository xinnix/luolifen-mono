# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is the 罗丽芬数字化系统 (Luolifen Digital System), a cosmetics multi-level distribution platform built on the Cool-Admin / Cool-Vue framework. The system does one-code-one-product (一物一码) tracking, inventory flow with box unpacking (拆包), and dealer-hierarchy management (总部→区域→门店). See `docs/dev/数据字典.md` for the data dictionary and `server/部署指南.md` for deployment.

## Repository Structure

This is a **single git repository** (`xinnix/luolifen-mono`) holding four apps. Each keeps its own lockfile and `node_modules` (no pnpm workspace). Open with `luolifen.code-workspace`.

| App | Path | Stack |
|---|---|---|
| Web admin | `admin/` | Cool-Vue (Vue 3 + Vite + Element Plus) |
| Backend API | `server/` | Cool-Admin (Midway.js + TypeORM) |
| Staff mini-program | `staffapp/` | COOL-UNI (uni-app + Vue3), HBuilderX project |
| User mini-program | `userapp/` | COOL-UNI, HBuilderX project; to be retired |

`agencyapp`, `web2weapp` and `bindTool` are not in this repository. weSale is a separate repository and stays an independent product.

Documents that span apps or are written for the client live under `docs/` (`product/`, `dev/`, `archive/`; index and placement rules in `docs/README.md`). Documents that belong to one app stay inside that app (`server/doc/`, `staffapp/doc/`, …). Deployment files are in `deploy/`. Do not add loose documents to the repo root.

### Two sets of repositories

Production is still released from the **old** repositories: `/Users/xinnix/code/luolifen/{server,admin,staffapp,userapp}`, each its own git repo (GitHub `xinnix/luolifen`, `luolifen-admin`, `luolifen-staff`, `luolifen-user`).

- Old repositories: **read-only** from here. Do not push to them, restructure them or touch their CI. A production hotfix is fixed and released there first.
- This repository: all new work goes to `next`.
- `main` mirrors the old production branches (`server` / `admin` / `userapp` at `8.x`, `staffapp` at `main`); `next` is the staging environment.
- The `prod-*` remotes point at the old repositories and have a deliberately invalid push URL.
- `server/.env` is an untracked local file (template `server/.env.example`); `server/src/comm/load-env.ts` loads it at startup, existing environment variables win. It holds the staff mini-program appid/secret, the AMap key, and the MySQL/Redis connection passwords. The WeChat Pay certificates are not present in this workspace; local development only uses `lily-dev`.

### Syncing production hotfixes

```bash
git checkout main
git fetch prod-server                               # also prod-admin, prod-staffapp, prod-userapp
git merge -s subtree prod-server/8.x                # staffapp: git merge -s subtree prod-staffapp/main
git checkout next && git merge main
```

Always use `-s subtree`: it maps the old repository's root onto `server/` (or `admin/`, …). A plain merge would drop the files at the repository root. Cool-Admin framework upgrades are merged the same way (`git merge -s subtree upstream/<version>`).

## Development Commands

### Backend (`server/`, port 8082)
```bash
cd server/
pnpm dev              # watch mode, local config (src/config/config.local.ts)
pnpm start            # NODE_ENV=production node ./bootstrap.js
pnpm build            # cool entity && bundle && mwtsc (regenerates src/entities.ts)
pnpm test             # jest (NODE_ENV=unittest)
pnpm test -- <file>   # run a single test file, e.g. pnpm test -- test/transfer.test.ts
pnpm cov              # jest --coverage
pnpm lint / lint:fix  # mwts check / fix
pnpm pm2:start / pm2:stop
```
`pnpm dev` regenerates `src/index.ts` via `cool check`; `pnpm build` regenerates `src/entities.ts` (auto-generated, do not hand-edit).

### Admin (`admin/`, dev port 9002)
```bash
cd admin/
pnpm dev              # vite dev, proxies /dev/* and /prod/* via src/config/proxy.ts
pnpm build / build-demo / build-static
pnpm type-check       # vue-tsc --build --force
pnpm lint / format
```

### Mobile apps (`staffapp/`, `userapp/`)
COOL-UNI scaffolds (uni-app + Vue3 + pinia). `staffapp/` builds from the command line (no HBuilderX needed):
```bash
cd staffapp/
pnpm dev:mp-weixin    # watch build → dist/dev/mp-weixin
pnpm build:mp-weixin  # release build → dist/build/mp-weixin (upload with WeChat DevTools)
```
`userapp/` (to be retired) stays an HBuilderX project. **After changing backend interfaces, run one staffapp build and commit the regenerated `build/cool/eps.json` / `eps.d.ts` together with the server changes** (same rule as `admin/`), otherwise CI-built artifacts carry stale API trees.
**Auto-generated files — never hand-edit:** `build/cool/eps.json` and `build/cool/eps.d.ts` are generated from backend EPS metadata by `@cool-vue/vite-plugin` in `vite.config.ts`. Frontend `service.*` types/methods come from these. To add/change an API, change the backend controller/entity and regenerate — don't patch these files. (See `staffapp/CLAUDE.md`.)

## Backend Conventions (`server/`)

These are enforced by team rules (`server/.cursorrules`, `server/.cursor/rules/*.mdc`) — follow them for all new code:
- **Language:** 始终使用中文，包括代码注释。
- **Version 8.x:** `@midwayjs/decorator` is deprecated — use `@midwayjs/core`. New entity/column styles (dict, options) required, not legacy ones.
- **No foreign keys:** TypeORM 0.3.20, but **never** use `@ManyToOne` / `@OneToMany` / `@ManyToMany` — join in queries instead (app-layer integrity only).
- **No custom SQL for CRUD:** use TypeORM APIs (`findOneBy`, `findBy`, `save`, `update`, `createQueryBuilder`). Raw SQL (`this.nativeQuery` / `this.sqlRenderPage` with `this.setSql(cond, sql, params)` for dynamic conditions) is acceptable for stats/complex read queries — never string-concatenate SQL (injection risk).
- **Controller is thin:** do **not** override `add`/`delete`/`update`/`info`/`list`/`page` in the controller, and no `@Provide()` on controllers. Business logic goes in the Service (override the method on an injected service and wire it via the `service:` option). Register plain service methods as endpoints via `serviceApis`.
- **Join-table queries** belong in the controller's `pageQueryOp`/`listQueryOp`: `join` (entity/alias/condition/type) + a **mandatory `select`** (`["a.*", "b.name", ...]`) — without `select`, multi-table queries break on duplicate id/createTime/updateTime columns.
- **Entity rules:**
  - Inherit `src/modules/base/entity/base.ts` BaseEntity and import it **exactly** as `import { BaseEntity } from '../../base/entity/base';` (don't go another level up).
  - Fields are camelCase (`studentNo`). Column dict vs options (8.x): `@Column({ comment:'状态', dict:['禁用','启用'], default:1 })` or `@Column({ comment:'分类', dict:'goodsType' })`.
  - VIRTUAL generated columns (`asExpression` + `generatedType`) for computed month/year/date query fields.
- **File names:** lowercase snake_case and concise — `info.ts`, `class.ts` inside a module — not `student_info.ts`, never camelCase filenames.
- **API paths:** flat camelCase — `/studentDetail`, never multi-segment `/student/detail`. Auto route prefix is `/<controller-subfolder-or-filename>/<module>/<method>`.
- **Module layout:** `src/modules/<name>/` with `config.ts` (required), `controller/admin|app`, `dto`, `entity`, `middleware`, `schedule`, `service`, optional `db.json` (seed data, supports `@childDatas`/`@id`) and `menu.json`. Auto-init is driven by `.lock` files in `/lock` — delete them to re-import db/menu.
- **Transactions:** use `@CoolTransaction({ isolation })` + the injected `queryRunner` (last param); must not be async.
- **Progress/spec:** before large changes, consult `server/openspec/AGENTS.md` (OpenSpec proposal workflow — `openspec validate <id> --strict`), `server/部署指南.md`, and the data dictionary `docs/dev/数据字典.md`.
- **Staging (`APP_ENV=staging`):** its database is a copy of production holding real people's records. Any new outbound call that reaches people, moves money or sends data outside must be wrapped in `isStaging()` from `server/src/comm/env.ts` and only log in staging — follow `msg/service/qywx.ts` and `user/service/sms.ts`. The server refuses to start in staging without its own JWT secrets or without `WX_STAFF_MINI_APPID` / `WX_STAFF_MINI_SECRET`; a staging database name not ending in `-staging` only logs a warning, while production mode connecting to a `-staging` database still refuses to start (`src/config/config.prod.ts`).
- **Logs in containers:** request errors are written to `~/logs/cool-admin/common-error.log` inside the container, not to `docker logs`.

## Frontend Conventions (`admin/`)

- **CRUD UI:** use the `cl-crud` component family (`cl-crud` + `cl-row`/`cl-refresh-btn`/`cl-add-btn`/`cl-filter`/`cl-table`/`cl-pagination`/`cl-dialog`), driven by `useTable`/`useDic` — see `admin/.cursor/rules/admin/crud.mdc`, `table.mdc`, `form.mdc`, `adv-search.mdc`.
- **Services:** generated from backend EPS metadata — call `await this.service.<module>.<entity>.<method>(params)`. Never hardcode by hand.
- **Routes/menus** are registered through menu.json / `config.ts` views+pipes (permission-controlled), not by registering routes manually.
- **Busy table pages** (dealer trees etc.) use El-Table `lazy` + `load` for on-demand node loading rather than loading full trees.
- **Verification:** when verifying page behavior, use the ego-lite browser (the `ego-browser` skill) to open the page, interact and confirm with screenshots — don't judge from code alone. Local admin dev: `http://localhost:9002`.

## Business Domain Conventions

Durable facts that trip up new code (see also project memory):
- **总部判定:** headquarters = `dealerId == 1` or `dealer.level === 0`. Never use `username === 'admin'` (HQ has many admin roles).
- **Product lookup** is by `catNumber`, not `productno` (deprecated).
- **`dealer.user.brandIds`** come back from the backend as `string[]` (TypeORM `simple-array`) — always `parseInt` before comparing against numeric brand ids. Reuse `OutboundPanel.parseBrandIds` in `admin/src/modules/inventory/components/OutboundPanel.vue`.
- **Code destroying (销毁)** happens only at HQ; item-code lists filter `isDestroyed` inconsistently — check and filter per query (`code.page` filters it; `pageUnboxed` does too; others may not). Unpacking sets `packStatus=2`; the canonical pattern is in `server/src/modules/inventory/service/transfer.ts`.

## Database & Infrastructure

Local dev (server `src/config/config.local.ts`):
- MySQL defaults to `127.0.0.1:3306` / `root` / `lily-dev` (`synchronize: true`); Redis defaults to `127.0.0.1:6379` db `12`. All connection parameters come from environment variables: locally fill `MYSQL_PASSWORD` / `REDIS_PASSWORD` in the untracked `server/.env` (template `server/.env.example`) — passwords have no code fallback. Default cache store is file-based (`CoolCacheStore`) unless redis is enabled.
- The server listens on port `8082`; `admin` dev proxies `/dev/*` → `http://127.0.0.1:8082` and `/prod/*` → `https://yima.luolifen.cn`.
- `server/docker-compose.yml` builds the server container (needs external MySQL/Redis) — it is for deployment, not for local DB provisioning.

Third-party parameters:
- **From environment variables only** (`server/.env` locally, compose `environment:` in deployments): `WX_STAFF_MINI_APPID` / `WX_STAFF_MINI_SECRET` (staff mini-program login, `staff/service/wx.ts`) and `AMAP_WEB_KEY` (geocoding). Never put these values back into source. With `NODE_ENV=production` the server refuses to start without the two `WX_STAFF_MINI_*` variables (`server/src/config/config.prod.ts`).
- **From the database**, edited in the admin UI — do not move these to env: customer mini-program appid/secret (`wx` plugin config), 企业微信 corpId/secret/agentId (`conf_conf`), per-brand 公众号/支付 fields (`brand_conf`), SMS and cloud-upload plugins.
- **JWT secrets**: env-overridable with a code fallback (`JWT_SECRET_BASE` / `_STAFF` / `_USER`); staging requires its own, production mode still falls back to the code literals.

Environments:
- **Production** — `https://yima.luolifen.cn`, Aliyun RDS `lily-prod`, image `xinnix2000/luolifen:latest` built by the old `xinnix/luolifen` repository's CI. Not touched from this repository.
- **Staging** — `https://staging-yima.luolifen.cn`, runs on branch `next` with `APP_ENV=staging` and its own JWT secrets, against a dedicated database (`lily-staging`) on the test machine's shared 1Panel MySQL instance, holding a sanitized copy of production that is synced by hand (Redis is a dedicated DB number on the shared 1Panel instance). Image `ghcr.io/xinnix/luolifen-mono/server:staging`. Staging must never reach real people or production data: wrap outbound side effects in `isStaging()` (`server/src/comm/env.ts`). Deployment files and runbook: `deploy/staging/`.
- **`staffapp` environments** — production by default; a staging build needs the untracked `staffapp/.env.production.local` (see `staffapp/CLAUDE.md`).

## Build & Deployment

- Backend: `cd server/ && pnpm build` → `dist/`; run with PM2 (`pnpm pm2:start`) or `Dockerfile`.
- Admin: `cd admin/ && pnpm build` → `dist/` static files (Dockerfile included; the site nginx config is mounted by the deployment dir). The service layer (EPS) comes from the committed `admin/build/cool/eps.json` — regenerate it by running the admin dev against a backend and commit it together with server interface changes, otherwise CI-built admin images have an empty service tree.
- Mini programs: `userapp/` — HBuilderX 发行 → `unpackage/dist/build/mp-weixin`; `staffapp/` — `pnpm build:mp-weixin` → `dist/build/mp-weixin`, uploaded with WeChat DevTools.
- `server/migrations/` holds versioned auto-run migrations (executed on container start in production/staging by `server/scripts/migrate.js`; see `server/migrations/README.md`). `server/sql/` holds frozen historical one-off manual scripts (not auto-run; see `server/sql/README.md`).
- CI: `.github/workflows/ci.yml` at the repository root builds `server/` and `admin/` and pushes both to GHCR — `main` → `:latest`, `next` → `:staging` (e.g. `ghcr.io/xinnix/luolifen-mono/server:staging`, `ghcr.io/xinnix/luolifen-mono/admin:staging`). Keep the packages private: the server image still carries the JWT fallback secrets. Production's own image comes from the old `xinnix/luolifen` repository's CI (Docker Hub) and is unrelated to this workflow.