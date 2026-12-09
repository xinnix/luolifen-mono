# P1 提案移交：员工端五角色——角色化今天页与工具页

## 状态

- 设计已获用户确认（全部决策点按默认值），提案已写好并通过 `openspec validate add-role-aware-staff-today --strict`。
- 用户已明确要求安排实施。
- 提案文件当前未提交，位于工作区：`luolifen-mono` 的 Orca 工作区「思考不同角色的关注任务和数据」（分支 HEAD 见该工作区）。

## 提案位置（本仓）

`server/openspec/changes/add-role-aware-staff-today/`

- `proposal.md`——Why / What Changes / Impact
- `design.md`——形态推导、glance v2 契约、指标-数据源映射、工具页过滤矩阵、回填与回滚
- `tasks.md`——分仓任务清单（§2-§3 本仓 server、§4 meiliclub、§5 staffapp、§6 验证）
- `specs/staff-role-glance/spec.md`、`specs/expert-store-binding/spec.md`——两个新能力的 spec delta

上位设计文档（P2-P4 路线与决策记录）：`docs/product/员工端角色任务与数据设计.md`

## 内容一句话

meiliclub `/api/staff/today` 的 glance 从写死 4 计数升级为按角色形态出 `metrics`（形态=scope×identities 推导：SELF+guide=美导、SELF+expert=美容师、STORE=店长、DEALER=负责人、HQ 维持现状）；早报人设按形态四版；staffapp 工具页宫格按形态过滤；本仓 `user_expert` 加 `storeId` 并回填；mono `/open/mall/query/overview` 扩展 `myPerformanceMonth`（美导当月业绩数）与 `mySalePoints`（美容师销售积分余额）。

## 实施建议拆分（两路可并行，契约已钉死在 design §2）

1. **本仓（server + staffapp + admin）**：tasks.md §2、§3、§5、§6——storeId 字段/回填/admin 表单、overview 扩展、staffapp normalizeToday 与 tools.vue 过滤、EPS 重生成随 commit。实现遵循仓库根/`server/CLAUDE.md` 规约（中文注释、薄 controller、EPS 不手改）。
2. **meiliclub 仓（`~/code/meiliclub`）**：tasks.md §4 共 6 条——StaffIdentity 加 identities、exchange 响应加 identities、today 服务 metrics+人设四版、spec 更新、真会话联调。该仓是 NestJS + Prisma，本变更**零 schema 变更**（影子记录已存 scope/roles/identities）。实施前先在该仓走它自己的工作流约定（见其 CLAUDE.md/AGENTS.md）。

## 关键约束（违反会返工）

- 形态推导只用 scope+identities，**不解析 roles 里的中文字符串**（库管标签是 P3）。
- 工具页过滤失败方向必须是"多看"：形态未知/会话缺失时全量展示。
- 回填 SQL 同名门店多匹配不自动猜，产出核对清单走管理端人工指认。
- 契约向后兼容：meiliclub 回滚后 staffapp 走 counts 四计数兜底；`degraded` 只表达 AI 文本降级，mono 调用失败不置真。
- 改 expert 实体后 admin 与 staffapp 的 `build/cool/eps.*` 必须重生成并随 commit。
- server 验证：`pnpm build`、`pnpm lint`、回填 SQL 在本地 yima-dev 演练；staffapp `pnpm build:mp-weixin`。

## 完成标准

tasks.md §6 三条全过：四身份实测今天页/工具页形态正确、仅 counts 的老形态渲染不受影响、server build/lint 通过。
