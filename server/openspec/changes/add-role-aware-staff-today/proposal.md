# Change: 员工端五角色 P1——今天页速览与工具页按角色形态 + 美容师档案门店归属

## Why

《员工端角色任务与数据设计》(docs/product/员工端角色任务与数据设计.md,2026-12-08)已确认按默认值实施。P1(阶段一)目标:用现有四个角色形态(经销商负责人/店长/美导/美容师)让今天页数据速览、早报人设、工具页宫格按角色分化;并落地 `user_expert.storeId`(美容师档案的门店归属),它是 P2 巡店名单、店长管店的数据前提。

现状:

- meiliclub `/api/staff/today` 的 glance 是写死的 4 个任务计数(`staff-today.service.ts:126`),早报人设写死「门店店长的工作助手」(:134),对所有角色一样;
- 员工会话身份只回 `{name, scope, dealerName, brandName}`,前端无法区分 SELF 下的美导/美容师;
- staffapp 工具页三段宫格全员一致(`tools.vue:110-135`),今天页 `normalizeToday` 已支持 metrics 数组渲染(`mall.ts:982`),只等数据侧按角色下发;
- `user_expert` 只有 `storeName` 字符串,没有 storeId,无法按门店查美容师;
- 美容师销售积分的账仍在 mono(`user_account.accountType=1` 的 `salePoints`),meiliclub 的积分账迁移未落地,但没有任何只读查询端点能把它带给员工端。

本变更统筹 P1 的三个落点:meiliclub 侧(today 契约与会话身份增量)、本仓 server(overview 扩展与 storeId)、staffapp(渲染与过滤)。库管标签(P3)、任务角色路由(P2)、巡店任务(P4)不在本变更。

## What Changes

### server(本仓)

- **美容师档案门店归属**:`user_expert` 实体新增 `storeId`(nullable + index);`sql/` 新增幂等加列 SQL 与按 `storeName = dealer_dealer.name(isStore=1)` 的回填 SQL,回填输出匹配/未匹配统计,未匹配的走管理端人工指认。
- **管理端指认入口**:admin 美容师表单(`admin/src/modules/user/views/expertForAdmin.vue`、`expert.vue`)的新增与编辑弹窗加门店选择(数据源为 isStore=1 的经销商下拉),列表加门店列。
- **只读查询 overview 扩展**:`/open/mall/query/overview` 响应新增两个字段——`myPerformanceMonth`(操作人为 SELF_GUID 时返回 `user_guide_performance_record` 当月条数,否则 null)、`mySalePoints`(操作人为 SELF_EXPERT 时返回其销售积分账户余额,否则 null)。仍只读,范围仍由操作人解析,不新增端点。

### meiliclub(归属仓;契约与实施清单随本变更,在该仓单独开工)

- **会话身份携带业务身份**:`POST /api/staff/auth/exchange` 响应的 `staff` 对象增加 `identities: ('guide'|'expert')[]`(取自影子记录 `staff_accounts.identities`,该字段已在);`StaffIdentity`(`staff.tokens.ts`)同步加 `identities`,守卫从影子记录带出。
- **今天页速览按形态**:`staff-today.service.ts` 按「形态推导规则」(design §1)组 `glance.metrics`,原 4 计数移入 `glance.counts` 保留;指标数据源 = 本地 CopilotTask 聚合 + `StaffMonoClientService.query('overview')`(mono 端点已就绪;调用失败降级为仅本地任务计数)。
- **早报人设按形态**:staff_today 场景 systemPrompt 从写死「门店店长」改为按形态四版(美容师/美导/店长/经销商负责人),生成输入追加 metrics;HQ 维持现状。
- meiliclub 侧**零 schema 变更**(影子记录已存 scope/roles/identities)。

### staffapp

- **契约兼容**:`normalizeToday`(`cool/service/mall.ts:956`)优先消费 `glance.metrics`(新)→ `body.metrics` → glance 四计数(老形态兜底);`MallSession.staff` 类型加 `identities`。
- **今天页**:metrics 渲染已支持,无结构改动。
- **工具页按形态过滤**:`pages/index/tools.vue` 产线分支按会话身份的 scope+identities 过滤三段宫格(矩阵见 design §5);形态未知时一律全量展示。

## Impact

- Affected specs: `staff-role-glance`(新能力)、`expert-store-binding`(新能力)
- Affected code:
  - server 修改:`user/entity/expert.ts`(加 storeId)、`mall/service/open/query.ts`(overview 扩展)、`mall/open_mall_contract.ts`(契约注释同步)、`admin/src/modules/user/views/expertForAdmin.vue`、`expert.vue`(表单加门店选择);新增 `sql/expert_store_backfill.sql`
  - meiliclub 修改(该仓):`apps/api/src/modules/staff/staff.tokens.ts`、`services/staff-session.service.ts`(exchange 响应)、`services/staff-today.service.ts`(metrics+人设)、`services/staff-today.service.spec.ts`
  - staffapp 修改:`cool/service/mall.ts`(normalizeToday / MallSession 类型)、`pages/index/tools.vue`(宫格过滤)
  - EPS 重生成:`admin/build/cool/eps.json`、`staffapp/build/cool/eps.json`(expert 实体变更后随 commit,仓规约)
- 复用不改:范围解析(`staff/service/scope.ts`)、票载荷(roles/identities 已在票里,`ticket.ts:258`)、`normalizeTask`、staffapp 今天页 metrics 渲染(`today.vue`)、`StaffMonoClientService`(通用 query 方法)
- 不做(后续阶段):库管 `dealer_keeper` 标签与独立形态(P3)、任务角色路由与兜底链(P2)、美导巡店/产品培训任务及「服务门店数/巡店完成率」指标(P4)、沉睡顾客与顾客结构指标(依赖 P2 核销即绑定)、美容师积分账迁美丽俱乐部(该仓 M1/M2 排期,P1 读 mono 现成账)、总部 HQ 专属速览、员工端「业绩登记到期」速览字段(依赖窗口扫描,P2 一并评估)
