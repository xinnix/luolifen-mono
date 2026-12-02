# Change: 美容师销售积分移交美丽俱乐部(一物一码侧)

> 状态:**骨架,暂不实施**。依赖门槛见下,美丽俱乐部侧(staff_points_accounts/员工钱包/兑换)就绪后再补全 design 与 tasks 并申请实施。

## Why

拆分方案 §4.10 已拍板(2026-11-27):美容师销售积分的**账、流水、兑换都在美丽俱乐部**——以美容师外部编号(`user_expert.salerCode`)为准建员工积分账户(不要求登录过员工端),流水结构照商城现有积分流水,与顾客积分不相混;兑换在美丽俱乐部积分商城(美容师按手机号关联到员工积分钱包)。一物一码只保留「判定该给哪位美容师多少积分」的判定权(核销、挂起激活、退货回收时),员工端(staffapp)只显示余额、明细并跳转。

现状:销售积分账在本仓——`user_account`(accountType=1,`salePoints`/`totalSalePoints`,按品牌,`boundExpertId` 关联美容师)+ 流水 `user_account_record`,入账/扣回逻辑在 `user/service/account.ts`;`user_expert.points/money` 为遗留字段(抽样为 0,待确认后废弃)。

## What Changes(本仓侧)

- **存量出快照**:导出 `user_account`(accountType=1)余额与 `user_account_record` 流水,锚定 `boundExpertId → user_expert.salerCode`(外部编号)+ 手机号,供美丽俱乐部建账导入(期初余额 + 历史流水)。快照时点与导入幂等键与美丽俱乐部约定。
- **增量切换**:核销/挂起激活/退货回收的销售积分,入账从「写本地 `user_account`」改为「经 `mall_event_outbox` 发事件」——新增事件 `expert_points.accrual` / `expert_points.reverse`(幂等键=凭证 id,允许负数扣回,与 N6 同口径),目标为该品牌美丽俱乐部凭据。
- **切换开关**:品牌粒度配置(brand_conf 或凭据 scopes),支持「双写过渡 → 停写本地」两段式,双写期本地账仅作对账源。
- **展示切换**:userapp 美容师积分/兑换入口随 userapp 退役下线;staffapp「我的积分」页通过商城会话(mallRequest)读余额明细,不在本仓建接口。
- **对账**:双写期输出「本地账 vs 事件回执」差异报表的查询口径(美丽俱乐部侧落账回执经只读查询通道或事件回执确认)。

## Impact

- Affected specs: `expert-points-handover`(新能力)、`itemcode-event-outbox`(新增事件类型)
- 依赖门槛(全部满足前不实施):
  1. 美丽俱乐部 `staff_points_accounts`/`staff_points_ledger` 建表与按凭证入账就绪;
  2. 积分商城员工钱包(手机号关联)就绪;
  3. `add-self-staff-login` 已上线(登录手机号 = 档案手机号,兑换关联链路成立);
  4. 存量快照时点、双写过渡期与对账口径与美丽俱乐部对齐。
- 复用不改:`mall_event_outbox` 投递机制、开放凭据/scopes、`user_account_record` 表结构(只读导出)、核销/退货业务逻辑本身(只替换入账落点)。
