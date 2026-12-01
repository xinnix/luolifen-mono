## ADDED Requirements

### Requirement: 统一数据范围解析

系统 SHALL 提供按登录身份解析数据范围的唯一入口:以 staff_staff.id 为输入,经 adminId 关联 base_sys_user 与 dealer_dealer,并按 user_guide/user_expert 上的 adminUserId 反查业务身份,输出 `{ type: hq|dealer|store|guide|expert, adminId, staffUserId, dealerId, guideId?, expertId? }`。判定顺序 SHALL 为:总部(level=0 或 dealerId=1)→ 美导 → 美容师 → 门店(isStore=1)→ 经销商。解析结果 SHALL 做短时进程内缓存。

#### Scenario: 门店店长解析为 store

- **WHEN** 某 staff_staff 的 adminId 挂在 isStore=1 的 dealer 上,且无 guide/expert 关联
- **THEN** 解析结果 type=store,dealerId 为该门店 id

#### Scenario: 美导身份优先于门店

- **WHEN** 某 staff_staff 的 adminId 同时能反查到 user_guide 且账号挂在 isStore=1 的门店 dealer 下
- **THEN** 解析结果 type=guide,并携带 guideId

### Requirement: 账号映射字段

user_guide 与 user_expert SHALL 各新增 nullable 的 adminUserId 列(带索引),用于任务派发与「我的顾客」范围计算;存量数据允许为空,为空时相关派发 SHALL 兜底到门店。

#### Scenario: 空值不阻塞

- **WHEN** 某条 user_guide 记录的 adminUserId 为空
- **THEN** 范围解析不报错,该美导不作为派发对象,任务兜底派给门店

### Requirement: 工具范围强制

ai 工具与任务接口的数据范围 SHALL 只取自范围解析结果;请求入参中任何 dealerId、adminId 等范围类参数 SHALL 被忽略,不得作为过滤依据。

#### Scenario: 入参伪造范围无效

- **WHEN** 门店账号在对话中要求「查总部经销商 1 的库存」,或入参携带 dealerId=1
- **THEN** 工具仍按其自身 dealerId 过滤,不返回其他经销商的数据
