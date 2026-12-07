## ADDED Requirements

### Requirement: D3 发件箱表与事务内写入

系统 SHALL 使用 `open_notify_outbox` 表保存一物一码到美丽俱乐部的事件：每行含全局唯一 eventId、type、payload、target、targetAppId、status、retryCount、nextRetryTime、deadLetterTime、lastError 与关联业务字段。业务事实与发件箱行 SHALL 在同一事务内写入（有业务 `queryRunner` 时用同一 manager）；无业务事务的预警创建 SHALL 自开本地事务，使预警行与发件箱行同生共死。发件箱写行故障 SHALL NOT 阻断业务主流程。

#### Scenario: 业务回滚不发事件

- **WHEN** 出库业务在发件箱写行之后、事务提交前回滚
- **THEN** `open_notify_outbox` 中不存在该事件的行

#### Scenario: eventId 幂等

- **WHEN** 同一 eventId 重复写入发件箱
- **THEN** `open_notify_outbox` 中该事件只有一行，重复写入被吞掉

#### Scenario: 目标未配置仍落行

- **WHEN** 品牌未配置美丽俱乐部凭据或 `mallBaseUrl` 时发生业务事实
- **THEN** 发件箱仍新增待投递行，告警日志记录缺配置，派发器负责后续重试或死信

### Requirement: D3 派发退避与死信

系统 SHALL 每分钟扫描 `status=待投递` 且 `nextRetryTime<=now` 的行，POST `{target}` 即 `POST /api/open/itemcode/events`；请求体 SHALL 含 eventId、type、payload、occurredAt，签名头 SHALL 使用开放通道凭据与 claim-revoked 先例相同的 HMAC-SHA256 协议。失败 SHALL 按 1 分钟、5 分钟、30 分钟、2 小时、6 小时、24 小时退避，第 7 次失败或非重试型 4xx SHALL 进入死信并写入 `deadLetterTime`；404/408/429 SHALL 继续重试。2xx SHALL 置已投递。`isStaging()` 为真时 SHALL 只记日志、不发真实外发请求。

#### Scenario: 连续失败进死信

- **WHEN** 目标商城不可达，事件连续投递失败 7 次
- **THEN** 该行状态为死信、`retryCount=7`、`deadLetterTime` 非空，后续不再自动投递

#### Scenario: D1 未上线

- **WHEN** D1 入站端点尚未部署并返回 404
- **THEN** 事件按退避表重试，不向业务抛错，最终按阈值进入死信

#### Scenario: 终态错误直接死信

- **WHEN** 商城返回未知事件类型/载荷非法等 400
- **THEN** 该行立即置死信并记录错误，不继续无限重试

#### Scenario: staging 不外发

- **WHEN** `APP_ENV=staging` 时派发器处理待投递行
- **THEN** 不发出 HTTP 请求，只记录日志并把行标记为已投递

### Requirement: D3 货事件埋点范围

系统 SHALL 在对应业务动作的同一事务里写入以下八条 `OUTBOX_EVENT_TYPES` 事件：`transfer.dispatched`（流转单发出）、`transfer.confirmed`（签收，人工/扫码/自动三路径）、`transfer.near_auto_confirm`（每日扫描即将自动收货）、`transfer.revoked`（撤销）、`transfer.exception_reported`（收货异常上报）、`transfer.exception_resolved`（异常处理完成）、`return.registered`（退货登记）、`stock.warning_created`（库存预警产生）。事件名 SHALL 与商城 D1 规则引擎一致，不改 mono 契约，不加 `itemcode.` 前缀。

#### Scenario: 出库产生发出事件

- **WHEN** 经销商完成一笔出库发货
- **THEN** 同一事务新增 `transfer.dispatched` 行，载荷含单号与收发货双方

#### Scenario: 签收关闭任务

- **WHEN** 人工扫码、人工整单或系统自动确认收货
- **THEN** 同一事务新增 `transfer.confirmed` 行，且同一流转单 dedupeKey 只落一行

#### Scenario: 预警与发件箱同事务

- **WHEN** 库存服务在业务事务内产生低库存/高库存预警
- **THEN** 预警行与 `stock.warning_created` 发件箱行使用同一 `queryRunner`，业务回滚时两行一起消失

### Requirement: D3 后台列表与手工重发

cool-admin SHALL 提供事件发件箱列表页，支持状态与事件类型筛选，并展示目标、重试次数、下次投递时间、死信时间、最近错误与载荷。死信行 SHALL 提供手工重发按钮，调用后台 `redeliver` 服务方法，把行重置为待投递、清零重试次数、清空死信时间；已投递事件 SHALL 保持幂等不再重发。新增实体与后台接口后 SHALL 按仓内流程重新生成 `server/src/entities.ts` 与 admin EPS 产物并提交。

#### Scenario: 状态筛选

- **WHEN** 管理员在发件箱列表选择「死信」状态
- **THEN** 列表只返回 `status=2` 的发件箱行

#### Scenario: 死信重发

- **WHEN** 管理员点击一条死信行的「手工重发」
- **THEN** 该行状态变为待投递、`retryCount=0`、`deadLetterTime` 清空，等待下一轮派发

#### Scenario: 已投递不重发

- **WHEN** 对已投递事件调用 `redeliver`
- **THEN** 行保持已投递状态，不产生重复投递
