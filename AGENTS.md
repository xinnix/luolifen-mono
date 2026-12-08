# AGENTS.md

This file provides guidance to Codex (Codex.ai/code) when working with code in this repository.

## Project Overview

This is the 罗丽芬数字化系统 (Luolifen Digital System), a cosmetics one-code-one-product (一物一码) platform built on the Cool-Admin framework. The system includes a web admin, a server backend, and two WeChat mini programs (staff and end users).

## Repository Structure

This is a **single git repository** (`xinnix/luolifen-mono`). Each app keeps its own dependencies, lockfile and `node_modules`; there is no pnpm workspace.

| App | Path | Stack |
|---|---|---|
| Web admin | `admin/` | Vue 3 + Element Plus (Cool-Vue) |
| Backend API | `server/` | Midway.js + TypeORM (Cool-Admin) |
| Staff mini-program (罗丽芬经销商助手) | `staffapp/` | uni-app, HBuilderX project |
| User mini-program (罗丽芬认证小程序) | `userapp/` | uni-app, HBuilderX project; scheduled to be retired |

- `agencyapp`, `web2weapp` and `bindTool` are **not** part of this repository.
- `docs/` holds documents that span apps or are written for the client (`product/`, `dev/`, `archive/`; index and placement rules in `docs/README.md`). Documents that belong to one app stay inside that app. Deployment files are in `deploy/`. Do not add loose documents to the repo root.
- weSale (the mall product) is a separate repository and stays an independent product.

## Two Sets of Repositories (read before committing)

Production is still released from the **old** repositories. This repository is for new work and the staging environment.

| | Old repositories | This repository |
|---|---|---|
| Local path | `/Users/xinnix/code/luolifen/{server,admin,staffapp,userapp}` — four independent git repos | `/Users/xinnix/code/luolifen-mono` |
| GitHub | `xinnix/luolifen` (server), `xinnix/luolifen-admin`, `xinnix/luolifen-staff`, `xinnix/luolifen-user` | `xinnix/luolifen-mono` |
| Job | Production releases | New development, staging environment |

- The old repositories are **read-only** as far as this repository is concerned. Do not push to them, restructure them, or change their CI. They are reachable here as the `prod-*` remotes, whose push URL is deliberately invalid.
- Production keeps pulling `xinnix2000/luolifen:latest` from Docker Hub, built by the old server repository. This repository's CI pushes to GHCR only.
- `server/.env` is an untracked local file (template `server/.env.example`), loaded at startup by `server/src/comm/load-env.ts`; it holds the staff mini-program appid/secret, the AMap key, and the MySQL/Redis connection passwords. The WeChat Pay certificates are **not** present in this workspace. Local development uses the local `lily-dev` database only.

## Branches

| Branch | Role |
|---|---|
| `main` | Mirrors the old repositories' production branches. Release-candidate line. |
| `next` | Staging environment. All new features land here and reach `main` at go-live. |

## Environments

| | Production | Staging | Local |
|---|---|---|---|
| URL | `https://yima.luolifen.cn` | `https://staging-yima.luolifen.cn` | server `:8001`, admin `:9000` |
| Server image | `xinnix2000/luolifen:latest` (old repo CI) | `ghcr.io/xinnix/luolifen-mono/server:staging` | `pnpm dev` |
| Database | Aliyun RDS `lily-prod` | Dedicated database `lily-staging` on the test machine's shared 1Panel MySQL — a sanitized copy of production, synced by hand | `lily-dev` |
| Config | `config.prod.ts` | `config.prod.ts` + `APP_ENV=staging` | `config.local.ts` |
| Mini program | Released version | Trial (体验版) version of the same appid | WeChat DevTools |

Staging rules:
- The staging database is a copy. Nothing flows back to production.
- Staging must never reach real people or production data. It runs with `APP_ENV=staging` and uses its own JWT secrets; a token issued by staging is rejected by production.
- Third-party parameters: `WX_STAFF_MINI_APPID` / `WX_STAFF_MINI_SECRET` (staff mini-program login) and `AMAP_WEB_KEY` come from environment variables only — never write these values into source. With `NODE_ENV=production` the server refuses to start without the two `WX_STAFF_MINI_*` variables (`server/src/config/config.prod.ts`). Customer mini-program credentials, 企业微信 and per-brand 公众号/支付 fields live in the database and are edited in the admin UI — leave them there.
- **Any outbound call that reaches people, moves money or sends data to an outside system must be wrapped in `isStaging()`** (`server/src/comm/env.ts`) and only log in staging. Existing guards: 企业微信 messages (`msg/service/qywx.ts`), SMS (`user/service/sms.ts`), the external beautician lookup (`user/service/account.ts`).
- Online plugin install is refused outside local (`plugin/service/info.ts` `install`).
- Staging deployment files and the server-side runbook live in `deploy/staging/`. The database copy is synced by hand and sanitized by `deploy/staging/sanitize.sql`; MySQL and Redis are a dedicated database / DB number on the test machine's shared 1Panel instances (not bundled with the compose); cloud upload plugins are disabled there and staging stores uploads locally.
- `staffapp` builds for staging only when `staffapp/.env.production.local` exists (see `staffapp/CLAUDE.md`). Never commit that file, and delete it before a production release.

## Syncing Production Hotfixes

A hotfix is fixed and released in the old repository first, then brought here:

```bash
git checkout main
git fetch prod-server                     # prod-admin / prod-staffapp / prod-userapp likewise
git merge -s subtree prod-server/8.x      # staffapp: git merge -s subtree prod-staffapp/main
git checkout next && git merge main
```

`-s subtree` maps the old repository's root onto `server/` (or `admin/`, …). A plain merge would put the files at the repository root — do not use one.

Framework upgrades from Cool-Admin are merged the same way: `git merge -s subtree upstream/<version>`.

## Development Commands

### Admin (Web Interface)
```bash
cd admin/
pnpm dev              # Start development server on port 9000
pnpm build            # Build for production
pnpm build-demo       # Build demo version
pnpm type-check       # TypeScript type checking
pnpm lint             # ESLint with auto-fix
pnpm format           # Prettier formatting
```

### Server (Backend API)
```bash
cd server/
pnpm dev              # Start development server with watch mode
pnpm start            # Start production server
pnpm build            # Build for production
pnpm test             # Run tests
pnpm lint             # Check code style
pnpm lint:fix         # Fix code style issues
```

### Mini Programs (uni-app)
`staffapp/` and `userapp/` are HBuilderX projects without npm scripts. Open the app folder in HBuilderX and use 运行 / 发行. `unpackage/dist/build/mp-weixin` is the output to upload with WeChat DevTools.

## Architecture

### Backend (Cool-Admin Framework)
- **Framework**: Midway.js with TypeORM
- **Database**: MySQL with Redis for caching
- **Modules**: Modular architecture with base, account, dealer, goods, order, etc.
- **Authentication**: JWT-based with 2-hour access tokens and 15-day refresh tokens
- **File Structure**: Each module has its own config, entities, services, and controllers

### Frontend (Cool-Vue Framework)
- **Framework**: Vue 3 + Vite + Element Plus
- **State**: Pinia for state management
- **Routing**: Vue Router with permission-based access control
- **API**: Auto-generated service layer from backend endpoints
- **Modules**: Feature-based modules in `src/modules/`
- **Verification**: when verifying page behavior, use the ego-lite browser (the `ego-browser` skill) to open the page, interact and confirm with screenshots — don't judge from code alone. Local admin dev: `http://localhost:9000`.

### Mini Programs (UniApp Framework)
- **Framework**: UniApp with Vue 3 for cross-platform mobile development
- **UI**: Cool-UI component library
- **Features**: Multi-language support, WeChat integration, barcode scanning

## Database & Infrastructure

### Local Development
- MySQL defaults to `127.0.0.1:3306` / `root` / `lily-dev`; Redis defaults to `127.0.0.1:6379` db 12. Connection parameters come from environment variables — locally fill `MYSQL_PASSWORD` / `REDIS_PASSWORD` in the untracked `server/.env` (template `server/.env.example`); passwords have no code fallback.
- `server/docker-compose.yml` is for deploying the server container against an external MySQL/Redis, not for local database setup

### Module System
Both frontend and backend use a modular architecture:
- Each business domain (account, dealer, goods, etc.) is a separate module
- Modules have their own configuration, services, and UI components
- Hot module replacement (HMR) supported in development

## Code Patterns

### Service Layer (Frontend)
Services are auto-generated from backend endpoints using the EPS (Endpoint to Service) system:
```typescript
// Auto-generated service calls
await this.service.account.user.page(params);
```

### Entity Management (Backend)
Entities use TypeORM decorators and follow Cool-Admin patterns:
```typescript
@Entity('account_user')
export class AccountUserEntity extends BaseEntity {
  // Entity definition
}
```

### Permission System
Role-based access control with:
- Menu permissions in `src/modules/base/menu.json`
- API permissions in backend controllers
- Frontend route guards based on user roles

## Testing

- Backend: Jest testing framework
- Run tests with `pnpm test` in server/
- Test files located in `test/` directory

## Build & Deployment

### Production Build
1. Backend: `cd server/ && pnpm build` → `dist/`
2. Admin: `cd admin/ && pnpm build` → `dist/` (static files; Dockerfile and nginx.conf included). Build it with a local server from the same commit running, so that the generated service layer (EPS) matches.
3. Mini programs: HBuilderX 发行.

### CI
`.github/workflows/ci.yml` builds `server/` and pushes to GHCR (`ghcr.io/xinnix/luolifen-mono/server`): `main` → `latest` and `main-<sha>`, `next` → `staging` and `next-<sha>`. The package must stay private — the image contains compiled credentials.

### PM2 Process Management
```bash
cd server/
pnpm pm2:start        # Start with PM2
pnpm pm2:stop         # Stop PM2 process
```
