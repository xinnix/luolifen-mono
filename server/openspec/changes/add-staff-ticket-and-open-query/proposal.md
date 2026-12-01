# Change: 员工端 AI 原生改造 M1——员工票、范围解析与只读查询通道(一物一码侧)

## Why

《员工端 AI 原生系统方案》(docs/product/,2026-11-27 修订)已拍板「按数据归属拆」:agent、任务、回访、记忆、内容、资讯建在美丽俱乐部(meiliclub),**不在本仓 server 建 ai/worktask 等模块**。本仓承担 M1 的一物一码侧职责(meiliclub/docs/staff-split-plan.md §5、§9):

- 员工端小程序要连两个后端,身份在一物一码:需要签发 120 秒员工票,让美丽俱乐部「认票不认密码」换出商城会话。
- agent 查货的数据走签名通道只读:五个只读查询接口 + 按操作人解析范围 + 每次调用留审计。
- 任务在美丽俱乐部生成:一物一码的「发货了、收货了、出异常了、卖出了」等事实要经事件发件箱可靠送达。
- 任务派不到美导本人:user_guide/user_expert 缺账号映射字段。

本变更不含 meiliclub 侧(换会话/守卫/收件箱/任务表,归该仓排期)与 staffapp 的 M2 页面(今天/任务,依赖商城接口就绪);staffapp 侧只做 M1 的接口层与会话管理。

## What Changes

### server

- **账号映射**:`user_guide`、`user_expert` 实体新增 `adminUserId`(nullable + index);`sql/` 新增幂等加列 SQL 与按手机号回填 SQL(后台可指认)。
- **统一范围解析**:新增 `staff/service/scope.ts`——按登录身份(staff_staff.adminId → base_sys_user → dealer_dealer)解析归属,判定顺序 HQ(level=0 或无上级)→ guide → expert → store(isStore=1)→ dealer,输出 `{ scopeType, adminId, staffUserId, dealerId, dealerPath, guideId?, expertId? }`;签票、只读查询、后续员工路由共用,结果短缓存。
- **签票接口**:staff 模块新增 `POST /app/staff/ticket`(员工 token)——校验员工与管理账号状态,解析范围与品牌,签 HMAC-SHA256 员工票(复用开放通道凭据 secret,签名串加 `staff-ticket:v1` 版本前缀域分离;120 秒有效、jti 防重放),连同美丽俱乐部地址(brand_conf 新字段 `mallBaseUrl`)与品牌信息一并返回。
- **只读查询接口**:mall 模块 `/open/mall/query/*` 新增五个端点——`inventory`、`transfers`、`performance`、`overview`、`products`(签名通道强制验签,凭据 scopes 增加 `query:*` 作用域,fail-closed);请求体带操作人 `staffUserId`,服务端按其解析范围,范围外经销商直接报错;新增 `open_mall_query_log` 审计表,每次调用落一条(凭据/操作人/端点/耗时/行数)。
- **事件发件箱**:新增 `mall/entity/event_outbox`(事件 id/类型/载荷/目标商城/状态/重试次数/下次投递)与投递服务(每分钟 schedule,指数退避,7 次进死信,后台可手工重发);发件箱行在业务事务内落库(不用事件总线,即发即忘会静默丢失)。M1 埋点:`transfer.outBound`(发出)、`confirmTransfer`(人工与自动确认)、`inventory/schedule` 自动确认扫描、每日新增「即将自动收货」扫描、`revokeOutBound`(撤销)、`reportException`/`resolveException`(异常上报/处理完成)、`createReturn`(退货登记)、库存预警落库后。

### staffapp

- **商城接口层与会话管理(M1 App 侧)**:新增 `cool/service/mall.ts` 会话助手——登录成功后异步签票(不阻塞登录)→ 调美丽俱乐部 `POST /api/staff/auth/exchange` 换商城会话 → 会话过期时自动重签重试一次;切换账号/登出时清掉商城会话;「人的事」请求统一走该层带商城会话。页面接线(M2 的今天/任务/对话)不在本轮。

## Impact

- Affected specs: `staff-scope`(新能力)、`staff-ticket`(新能力)、`mall-open-query`(新能力)、`itemcode-event-outbox`(新能力)
- Affected code:
  - server 新增:`modules/staff/service/scope.ts`、`modules/staff/service/ticket.ts`、`modules/mall/service/open/query.ts`、`modules/mall/controller/open/query.ts`、`modules/mall/service/outbox.ts`、`modules/mall/schedule/outbox.ts`、`modules/mall/schedule/nearAutoConfirm.ts`、`modules/mall/entity/event_outbox.ts`、`modules/mall/entity/query_log.ts`、`sql/staff_account_mapping.sql`
  - server 修改:`user/entity/guide.ts`、`user/entity/expert.ts`(加 adminUserId)、`globalConf/entity/conf` 或 brand_conf(加 mallBaseUrl)、`inventory/service/transfer.ts`、`inventory/service/return.ts`、`inventory` 预警落库处、`modules/mall/open_mall_contract.ts`(契约补 query 端点与事件类型)、`modules/mall/config.ts`(scopes 枚举)
  - staffapp 新增:`cool/service/mall.ts`
  - staffapp 修改:登录成功链路(异步签票)、账号切换/登出清理
- 复用不改:`mall/service/sign.ts`(验签)、`open_app_credential`(凭据/scopes)、`transfer` 既有业务逻辑(只在提交后追加发件箱写行)、EPS 自动生成
- 不做(归属他仓或后续里程碑):meiliclub 的换会话/守卫/收件箱/任务/staff 模块(M1 该仓侧)、顾客类事件埋点(M3)、销售积分凭证、staffapp 五页签与页面(M2)、业绩登记等接住清单接口(§5.5,M2 评估)
