<!-- OPENSPEC:START -->
# OpenSpec Instructions

These instructions are for AI assistants working in this project.

Always open `@/openspec/AGENTS.md` when the request:
- Mentions planning or proposals (words like proposal, spec, change, plan)
- Introduces new capabilities, breaking changes, architecture shifts, or big performance/security work
- Sounds ambiguous and you need the authoritative spec before coding

Use `@/openspec/AGENTS.md` to learn:
- How to create and apply change proposals
- Spec format and conventions
- Project structure and guidelines

Keep this managed block so 'openspec update' can refresh the instructions.

<!-- OPENSPEC:END -->

# 罗丽芬数字化系统后端（server）

Midway.js + TypeORM 后端（Cool-Admin 8.x），本地开发端口 `8082`（容器内部署固定 `8001`）。业务领域约定、本地环境见根目录 `../CLAUDE.md`。完整开发规范见 `.cursor/rules/*.mdc`（module/controller/service/db/task 等），本节是强制的核心规则。

## 命令

```bash
pnpm dev              # watch 模式（本地配置 src/config/config.local.ts，MySQL lily-dev）
pnpm build            # cool entity && bundle && mwtsc —— 重新生成 src/entities.ts
pnpm test             # jest（NODE_ENV=unittest）
pnpm test -- <file>   # 单个测试文件，如 pnpm test -- test/transfer.test.ts
pnpm cov / ci         # jest --coverage
pnpm lint / lint:fix  # mwts check / fix
pnpm start            # 生产启动（node ./bootstrap.js）
pnpm pm2:start / pm2:stop
```

`pnpm dev` 会用 `cool check` 重写 `src/index.ts`；`pnpm build` 重新生成 `src/entities.ts`——均为自动生成文件，禁止手改。

## 编码规范（团队强制，写新代码必须遵守）

- **语言**：始终使用中文，包括代码注释。
- **8.x 版本**：`@midwayjs/decorator` 已弃用，用 `@midwayjs/core`；实体用 8.x 新写法（`dict`/`options` 配置）。
- **禁用外键**：TypeORM 0.3.20，但**禁止** `@ManyToOne` / `@OneToMany` / `@ManyToMany`——关联查询在查询层做，不建外键约束。
- **Controller 薄**：
  - **不重写** `add`/`delete`/`update`/`info`/`list`/`page`；业务逻辑写在 Service（继承 `BaseService`），重写后经 `@CoolController({ service: XxxService })` 生效。
  - Controller **不加** `@Provide()`。
  - 普通 service 方法可注册为接口：`@CoolController({ serviceApis: ['method', { method: 'x', summary: '...' }] })`（POST）。
  - 联表查询写在 `pageQueryOp`/`listQueryOp` 的 `join`（`{ entity, alias, condition, type }`），**必须同时配 `select: ['a.*', 'b.name', ...]`**，否则多表查询会因重复的 id/createTime/updateTime 字段报错。
- **SQL 使用限制**：日常 CRUD 用 TypeORM API。`this.nativeQuery` / `this.sqlRenderPage`（分页）/ `this.entityRenderPage` 用于统计与复杂查询；动态条件用 `this.setSql(cond, sql, params)`，**禁止字符串拼接 SQL**（注入风险）。
- **事务**：`@CoolTransaction({ isolation })` + 注入的 `queryRunner`（最后一个参数），方法不能是 async，内部用 `queryRunner.manager` 操作。
- **Entity**：
  - 继承 `src/modules/base/entity/base.ts` 的 `BaseEntity`（8.x 起不在 `@cool-midway/core` 里），import 固定为 `import { BaseEntity } from '../../base/entity/base';`，层级只许 2 级→base，不能多一层。
  - 字段驼峰（`studentNo`）；虚拟字段用 `asExpression + generatedType: 'VIRTUAL'`。
  - 字典/选项 8.x 写法：`@Column({ comment: '状态', dict: ['禁用', '启用'], default: 1 })` 或 `@Column({ comment: '分类', dict: 'goodsType' })`。
- **命名与路由**：
  - 文件名小写**下划线**且简洁：模块内 `info.ts`、`class.ts`，不要 `student_info.ts`；禁止驼峰文件名。
  - 接口路径扁平驼峰：`/studentDetail`，禁止多级 `/student/detail`。
  - 自动路由前缀：`/controller/子目录或文件名/模块名/方法名`，如 `controller/admin/code.ts` → `/admin/itemcode/code/xxx`。

## 模块结构

`src/modules/<name>/` 下：`config.ts`（必须）、`controller/`（分 `admin/` 后台、`app/` 小程序接口）、`dto/`、`entity/`、`middleware/`、`schedule/`、`service/`、可选 `db.json`（初始化数据，支持 `@childDatas`/`@id` 层级导入）与 `menu.json`（菜单）。首次启动自动导入，`/lock` 目录生成 `.lock` 文件后不再重复导入，删除即可重新导入。

多租户关闭（`cool.tenant.enable`），软删除开启（`cool.crud.softDelete`）、插入模式 `upsert: 'save'`。

## 数据集与文档

- 数据字典：仓库 `docs/dev/数据字典.md`（大文档，按需搜索，勿整读）。
- 部署：`部署指南.md`；Docker：`Dockerfile`、`docker-compose.yml`（构建服务器容器，MySQL/Redis 需外部存在）。
- 自动迁移 SQL：新 schema 变更放 `migrations/`（`<14位时间戳>_<snake_case>.sql`，容器启动时由 `scripts/migrate.js` 自动执行，规范见 `migrations/README.md`）；`pnpm test` 含 runner 单测，`node scripts/check-migrations.js` 做文件名与危险 SQL 检查（CI 同款）。历史一次性脚本在 `sql/`（已冻结，不参与自动迁移，见 `sql/README.md`）；数据回填/破坏性/人工脚本仍放 `sql/` 人工执行。
- 私密参数只从环境变量来：员工端小程序 appid/secret（`WX_STAFF_MINI_APPID`、`WX_STAFF_MINI_SECRET`，登录用）、高德 key（`AMAP_WEB_KEY`）、数据库与 Redis 连接参数（`MYSQL_*` / `REDIS_*`，config 文件里只留非敏感默认值，密码没有代码兜底）。本地放不入库的 `.env`（模板 `.env.example`），启动时由 `src/comm/load-env.ts` 加载。不要把这些值写回代码。顾客端小程序、企微、按品牌的公众号与支付配置在数据库里，由后台界面维护。