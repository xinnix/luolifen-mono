# Tasks: 角色化今天页速览与工具页(P1)

## 1. OpenSpec

- [x] 1.1 提案文件(proposal/design/tasks/spec delta)就绪,`openspec validate add-role-aware-staff-today --strict` 通过

## 2. server:美容师档案门店归属

- [ ] 2.1 `user/entity/expert.ts` 加 `storeId`(int, nullable, index,中文注释);本地 synchronize 自动加列
- [ ] 2.2 `sql/expert_store_backfill.sql`:幂等加列 + 按 storeName 精确匹配回填(isStore=1)+ 未匹配行核对 SELECT;本地 yima-dev 演练,记录匹配/未匹配统计
- [ ] 2.3 `admin/src/modules/user/views/expertForAdmin.vue`、`expert.vue`:新增/编辑表单加「所属门店」下拉(isStore=1 dealer),列表加门店列
- [ ] 2.4 EPS 重生成:admin 与 staffapp 各跑一次 dev,刷新 `build/cool/eps.json` / `eps.d.ts` 随 commit

## 3. server:overview 扩展

- [ ] 3.1 `mall/service/open/query.ts` overview() 加 `myPerformanceMonth`(SELF_GUID 时当月业绩条数)/ `mySalePoints`(SELF_EXPERT 时销售积分余额),其余 null;`mall/open_mall_contract.ts` 契约注释同步
- [ ] 3.2 手测:美导/美容师/店长三种身份调 overview,断言两字段正确性(null 与非 null 两侧)

## 4. meiliclub(该仓执行,契约见 design §1-§4)

- [ ] 4.1 `staff.tokens.ts` `StaffIdentity` 加 `identities`;会话守卫从影子记录 `staff_accounts.identities` 带出
- [ ] 4.2 `staff-session.service.ts` auth/exchange 响应 `staff` 对象加 `identities`
- [ ] 4.3 `staff-today.service.ts`:`resolveForma`(scope×identities,guide 优先)+ `glance` 改为 `{counts, metrics}` + `StaffMonoClientService.query('overview')` 接入(失败降级仅本地计数,degraded 不置真)
- [ ] 4.4 早报人设按形态四版(beautician/trainer/manager/owner,HQ 兜底),生成输入追加 forma 与 metrics
- [ ] 4.5 `staff-today.service.spec.ts` 更新:四形态 metrics、overview 失败降级、counts 保留、HQ 现状
- [ ] 4.6 该仓 lint/test 通过;真会话四形态联调(metrics 值与本地/mono 数据对得上)

## 5. staffapp

- [ ] 5.1 `cool/service/mall.ts`:`MallSession.staff` 类型加 `identities`;`normalizeToday` 加 `glance.metrics` 优先层(优先级 glance.metrics → body.metrics → counts 四计数兜底,上限 4 条)
- [ ] 5.2 `pages/index/tools.vue`:产线分支按 scope+identities 过滤三段宫格(design §5 矩阵;形态未知全量展示)
- [ ] 5.3 `pnpm build:mp-weixin` 编译通过

## 6. 验证

- [ ] 6.1 四种身份(负责人/店长/美导/美容师)登录实测:今天页 metrics 各自正确、工具页过滤正确、HQ 维持现状
- [ ] 6.2 老客户端兼容:仅下发 counts(不带 metrics)时 staffapp 四计数渲染不受影响
- [ ] 6.3 server `pnpm build` / `pnpm lint` 通过
