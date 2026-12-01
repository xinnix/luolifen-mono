## 1. OpenSpec

- [x] 1.1 提案文件(proposal/design/tasks/spec delta)就绪,`openspec validate add-staff-ticket-and-open-query --strict` 通过

## 2. server:账号映射与范围解析

- [x] 2.1 `user/entity/guide.ts`、`user/entity/expert.ts` 加 `adminUserId`(nullable + index);`sql/staff_account_mapping.sql` 幂等加列 + 按手机号回填(admin.dealer 与 guide/expert.dealer 一致者优先),本地执行
- [x] 2.2 新增 `staff/service/scope.ts`:解析链 + HQ→SELF_GUID→SELF_EXPERT→STORE→DEALER 判定 + dealerPath 上溯 + 60s 缓存

## 3. server:签票

- [x] 3.1 brand_conf 加 `mallBaseUrl`(幂等 SQL);scopes 枚举扩 `query:*` 与 `staff:ticket`(统一收口在 `mall/open_error.ts` 的 OPEN_SCOPES,契约文件给 QUERY_SCOPES/STAFF_TICKET_SCOPE 常量;凭据管理页校验同源)
- [x] 3.2 新增 `staff/service/ticket.ts`:状态校验、范围解析、组票、域分离 HMAC、120s、限流;返回 ticket + mall 信息
- [x] 3.3 staff controller/app 暴露 `POST /app/staff/ticket/issue`(ctx.staff 鉴权;cool-admin 自动路由带方法名,实际路径为 /app/staff/ticket/issue)

## 4. server:只读查询通道

- [x] 4.1 契约文件补 query 端点与错误码(SCOPE_DENIED);新增 `open_mall_query_log` 审计实体
- [x] 4.2 新增 `mall/service/open/query.ts`:五个查询(inventory/transfers/performance/overview/products),范围取操作人解析、品牌取凭据交集、分页 ≤200
- [x] 4.3 新增 `mall/controller/open/query.ts`:验 scopes(fail-closed)+ 统一审计落库

## 5. server:事件发件箱

- [x] 5.1 新增 `mall_event_outbox` 实体 + `mall/service/outbox.ts`(事务内写行、投递 POST 验签、指数退避、7 次死信)
- [x] 5.2 `mall/schedule/outbox.ts` 每分钟投递;`mall/schedule/near_confirm.ts` 每日 9 点扫描(距自动确认 ≤2 天)
- [x] 5.3 埋点 8 处:outBound / doConfirmReceipt(人工扫码+人工整单+系统自动三路径)/ revokeOutBound / reportException / resolveException / createReturn / 预警统一落库点(warning/event/warning.ts)/ near_auto_confirm

## 6. staffapp:会话助手

- [x] 6.1 新增 `cool/service/mall.ts`:ensureSession(签票→换会话,并发合并、storage 持久化)、mallRequest(401 自动重签一次)、切换账号/登出清理(user store clear() 里清)
- [x] 6.2 登录成功链路异步触发 ensureSession(finishLogin 里 warmUpMallSession,失败静默不阻塞登录)

## 7. 验证

- [x] 7.1 server `pnpm build`、`pnpm lint` 通过;staffapp HBuilderX CLI 编译通过
- [x] 7.2 签票实测(总部身份,lily-dev):票结构(brand/staff/org/roles/identities/scope)与 120s/jti 正确;域分离正反验签通过。门店/经销商身份的范围差异由 scope service 单元逻辑与范围类查询用例覆盖(本地库暂缺多身份数据)
- [x] 7.3 只读查询实测:`test/staff_m1_handcheck.cjs` 五端点全通;越权指定经销商 403 SCOPE_DENIED(临时造门店员工验证)、自己门店放行、无 query 作用域 403、签名错误 401、SCOPE_NOT_FOUND 404;审计表有行(含失败记录)
- [x] 7.4 发件箱实测:emit 落库、不可达目标退避(第 1 次失败 1-2 分钟)、第 7 次失败置死信、死信不再自动投递、redeliver 重发计数清零、同 dedupeKey 幂等一行、品牌不在凭据白名单不建行(有凭据白名单外实测)、白名单内路由正确;事务联动实测:SERIALIZABLE 事务内 emit 行可见,事务回滚行消失。业务方法集成(真实出库触发)留待 staging 验证
- [x] 7.5 签票票结构与验签:同 secret+前缀验票通过;无前缀密钥验票失败(域分离生效)
