## ADDED Requirements

### Requirement: 统一范围解析

系统 SHALL 提供按登录身份解析数据范围的唯一入口(staff/service/scope.ts):以 staff_staff.id 为输入,经 adminId 关联 base_sys_user 与 dealer_dealer,并按 user_guide/user_expert 上的 adminUserId 反查业务身份,输出 `{ scopeType: HQ|DEALER|STORE|SELF_GUID|SELF_EXPERT, adminId, staffUserId, dealerId, dealerName, isStore, dealerPath, guideId?, expertId? }`。判定顺序 SHALL 为:总部(dealer 层级为 0 或无上级)→ 美导 → 美容师 → 门店(isStore=1)→ 经销商。解析结果 SHALL 做短时进程内缓存。dealerPath SHALL 为从总部到本级的经销商 id 链。

#### Scenario: 门店店长解析为 STORE

- **WHEN** 某 staff_staff 的 adminId 挂在 isStore=1 的 dealer 上,且无 guide/expert 关联
- **THEN** 解析结果 scopeType=STORE,dealerPath 为总部到该门店的 id 链

#### Scenario: 美导身份优先于门店

- **WHEN** 某 staff_staff 的 adminId 同时能反查到 user_guide 且账号挂在 isStore=1 的门店 dealer 下
- **THEN** 解析结果 scopeType=SELF_GUID,并携带 guideId

#### Scenario: 总部判定不依赖默认层级

- **WHEN** 某 dealer 的层级字段为默认值 1 且存在上级
- **THEN** 该 dealer 不被判为总部

### Requirement: 账号映射字段

user_guide 与 user_expert SHALL 各新增 nullable 的 adminUserId 列(带索引),并按手机号回填(管理员的经销商与 guide/expert 的经销商一致者优先);后台可人工指认。字段为空时相关解析不报错,派发与「我的顾客」类能力兜底到门店。

#### Scenario: 空值不阻塞解析

- **WHEN** 某条 user_guide 记录的 adminUserId 为空
- **THEN** 范围解析正常返回,该美导不作为 SELF 身份出现

#### Scenario: 回填幂等

- **WHEN** 回填 SQL 在同一数据库执行两遍
- **THEN** 第二遍不产生新的更新,已人工指认的 adminUserId 不被覆盖

### Requirement: 范围只来自服务端解析

签票、只读查询接口的数据范围 SHALL 只取自范围解析结果;请求入参中任何 dealerId、adminId 等范围类参数 SHALL 被忽略,不得作为过滤依据。范围外查询 SHALL 报错且不返回数据。

#### Scenario: 入参伪造范围无效

- **WHEN** 只读查询请求体携带 dealerId=1(总部)而操作人是门店账号
- **THEN** 接口仍按操作人自身范围过滤,返回数据不含其他经销商的行
