## ADDED Requirements

### Requirement: 事件发件箱落库

一物一码侧的业务事实 SHALL 经发件箱表(`mall_event_outbox`)可靠外发:每行含全局唯一 eventId、类型、payload、目标商城 appId、状态(待投递/已投递/死信)、重试次数、下次投递时间。发件箱行 SHALL 与业务写同事务落库(有事务上下文时用同一 queryRunner),不得使用即发即忘的事件总线。

#### Scenario: 业务回滚不发事件

- **WHEN** 出库业务在发件箱写行之后、事务提交前回滚
- **THEN** 发件箱中不存在该事件的行

#### Scenario: eventId 幂等

- **WHEN** 同一 eventId 重复写行
- **THEN** 发件箱中该事件只有一行

### Requirement: 埋点范围(M1)

以下业务事实 SHALL 在 M1 写入发件箱:流转单发出(outBound)、流转单确认(人工与自动确认两条路径)、流转单撤销(revokeOutBound)、收货异常上报(reportException)与处理完成(resolveException)、退货登记(createReturn)、库存预警产生,以及每日一次的「即将自动收货」扫描(流转中且距自动确认不超过 2 天)。目标商城 SHALL 为该品牌美丽俱乐部凭据;接收方凭据不存在时 SHALL 不建行并记警告日志。

#### Scenario: 出库产生发出事件

- **WHEN** 经销商完成一笔出库发货
- **THEN** 发件箱新增 transfer.dispatched 行,载荷含单号与收发货双方

#### Scenario: 自动确认也发事件

- **WHEN** 定时任务自动确认一笔流转单
- **THEN** 发件箱新增 transfer.confirmed 行,载荷标注确认方式为自动

#### Scenario: 无接收方不建行

- **WHEN** 品牌未配置美丽俱乐部凭据时发生退货登记
- **THEN** 发件箱无新行,日志记录一条警告

### Requirement: 投递与退避

系统 SHALL 以定时任务(每分钟)投递待投递事件:按定制方案签名协议 POST 目标商城事件接口;失败按指数退避重试(起始 1 分钟,倍增,上限 1 小时),连续 7 次失败置死信;投递成功置已投递。已投递的事件重复投递 SHALL 被跳过(幂等)。

#### Scenario: 失败重试进死信

- **WHEN** 目标商城不可达,事件连续投递失败 7 次
- **THEN** 该行状态为死信,retryCount=7,后续不再自动投递

#### Scenario: 恢复后投递成功

- **WHEN** 死信行被后台重发且目标商城恢复
- **THEN** 行状态置为已投递
