## ADDED Requirements

### Requirement: 对话协议

ai 模块 SHALL 提供 app 端对话接口:请求为 `{ sessionId?, text, context? }`,sessionId 为空则新建会话;会话按 staff_staff.id 归属,消息在服务端保留 30 天。响应 SHALL 为消息块数组,类型覆盖 text/card/script/action/link/stage;action 为 P3 预留类型,本轮协议保留、不产生。

#### Scenario: 新会话首轮

- **WHEN** 不带 sessionId 调用对话接口
- **THEN** 创建新会话,返回块中包含该会话 sessionId,历史消息可在后续请求中延续

#### Scenario: 顾客手机号不进模型

- **WHEN** 任一工具返回顾客数据
- **THEN** 工具结果与消息块中均不包含顾客手机号字段

### Requirement: 模板路由降级

当无可用模型接入(provider 未启用或 env 未配置 key)或模型调用失败时,对话 SHALL 降级为模板路由:按关键词意图匹配调用对应只读工具并格式化为 text/card/link 块,回答 SHALL 标注「AI 暂未接入,当前为模板问答」;无法识别意图时 SHALL 返回能力说明。早报 SHALL 同样降级为模板拼装。

#### Scenario: 无 key 问库存

- **WHEN** 未配置 AI_API_KEY,员工问「我的库存怎么样」
- **THEN** 返回其范围内库存汇总 card(总库存/预警数)与查看明细 link,并带模板问答标注

#### Scenario: 意图未命中

- **WHEN** 员工问「今天天气怎么样」
- **THEN** 返回能力说明,不虚构数据

### Requirement: 只读工具与预算

ai 模块 SHALL 登记只读工具:query_transfer、query_inventory、query_performance、query_task_stats、search_customers;每次调用 SHALL 留痕(工具名、参数摘要、耗时)。LLM 运行 SHALL 受三道闸门约束:最多 5 轮、总时限 30 秒、单轮 20 秒,超限时返回已查得结果并说明未查完。

#### Scenario: 工具留痕可审计

- **WHEN** 一次对话调用了 2 个工具
- **THEN** ai_run 记录包含两次调用的工具名、耗时与参数摘要,且本次运行的场景、身份、耗时均已留档

#### Scenario: 超时优雅返回

- **WHEN** 模型循环超过总时限
- **THEN** 接口在时限内返回已获得的工具结果并附说明,不抛出未处理异常

### Requirement: 早报生成与缓存

ai 模块 SHALL 提供早报接口:汇总登录人当天待办并输出「先做什么、为什么」的排序建议与前三条待办;同一登录人当天 SHALL 复用首次生成结果(当天缓存),次日重新生成。

#### Scenario: 当天缓存复用

- **WHEN** 同一员工当天第二次调用早报接口
- **THEN** 返回与首次一致的结果,且不重新执行工具循环

### Requirement: 场景配置

ai 场景 SHALL 以数据表配置:人设提示词、工具白名单、预算、欢迎语、推荐问题;未命中已配置场景的对话 SHALL 落到默认问数场景。

#### Scenario: 白名单强制

- **WHEN** 模型在 today 场景尝试调用不在该场景白名单内的工具
- **THEN** 运行时拒绝该调用并记录留痕
