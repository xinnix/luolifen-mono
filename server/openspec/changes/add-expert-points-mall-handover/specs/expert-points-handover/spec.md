## ADDED Requirements

### Requirement: 销售积分判定在本仓、账在美丽俱乐部

一物一码 SHALL 保留美容师销售积分的判定权(核销、挂起激活、退货回收时判定美容师与数额),入账 SHALL 经事件发件箱以 `expert_points.accrual`/`expert_points.reverse` 投递美丽俱乐部,幂等键 SHALL 为积分凭证 id,退货扣回 SHALL 允许负数。本地 `user_account` 销售池 SHALL 在停写后不再作为余额来源。

#### Scenario: 核销产生销售积分

- **WHEN** 顾客核销一物一码凭证且判定归属某美容师
- **THEN** 发件箱落一条 accrual 事件(幂等键=凭证 id),本地销售池按开关双写或停写

#### Scenario: 退货扣回

- **WHEN** 已入账销售发生退货回收
- **THEN** 发出 reverse 事件,数额为负,美丽俱乐部扣回不因余额不足失败

### Requirement: 存量快照可对账

存量移交 SHALL 以美容师外部编号(salerCode)为锚导出余额与流水,导出 SHALL 附自校验(期初+流入-流出=期末),美丽俱乐部导入 SHALL 可用同一校验核对。

#### Scenario: 快照自校验

- **WHEN** 按快照时点导出某品牌全部美容师账户
- **THEN** 每账户「流水合计 = 期末余额」,不平账户在导出中显式标记
