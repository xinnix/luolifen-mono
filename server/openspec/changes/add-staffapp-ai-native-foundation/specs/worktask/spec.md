## ADDED Requirements

### Requirement: 任务规则与生成

系统 SHALL 提供任务规则表(后台可配启停与延时),并预置两条规则:售后回访(产品售出 2 天后)与复购提醒(产品售出 45 天后)。inventory 模块 SHALL 在售出记录落库时发出 `inventory.sold.created` 事件;worktask 模块消费该事件按规则生成任务,同一 `ruleId + relatedType + relatedId` SHALL 只生成一条。任务派给规则指定的归属人(售出记录推荐人美导优先,经 adminUserId 解析;无归属人时兜底门店),任务记录解析后的执行人 adminId。

#### Scenario: 同一售出只生成一条售后回访

- **WHEN** 同一条售出记录的事件被重复消费两次
- **THEN** 售后回访任务仍只有一条

#### Scenario: 美导无账号映射时兜底

- **WHEN** 售出记录的推荐人美导未配置 adminUserId
- **THEN** 任务派给售出门店的店长账号,不丢失

### Requirement: 任务状态流转

任务 SHALL 有三种状态:待办、已完成(带结果)、已过期。任务创建后即为待办,dueTime 未到的任务在列表与角标中 SHALL 置后且不计入当日待办;超期未完成(dueTime+24 小时)由定时任务置为已过期。app 端 SHALL 提供任务分页(按登录人范围)、完成登记(结果:未接通/已联系/有意向/已复购 + 备注)、改期三类操作,操作写 worktask_log。

#### Scenario: 完成登记留痕

- **WHEN** 员工将一条任务登记为「已复购」并提交
- **THEN** 任务状态变为已完成,result 保存结果与备注,worktask_log 新增一条完成记录

#### Scenario: 改期生效

- **WHEN** 员工将待办任务改期 3 天
- **THEN** dueTime 向后偏移 3 天,状态保持待办,日志留痕

### Requirement: 任务话术生成

任务卡 SHALL 在被打开时生成话术并缓存:模型可用时经 generate_script 结合顾客要点生成;不可用时按顾客名、产品名、购买时长模板拼装。话术 SHALL 可由前端展示、复制,手机号 SHALL 不出现在话术接口返回之外的话术文本中且不允许复制拨号以外的方式获取。

#### Scenario: 无模型时返回模板话术

- **WHEN** 未配置 AI_API_KEY 时打开任务卡
- **THEN** 话术接口返回按模板拼装的话术文本,并缓存到该任务

### Requirement: 待办角标数量

app 端 SHALL 提供登录人当日待办数接口(仅统计 dueTime 已到期的待办),staffapp 任务 tab 角标 SHALL 取自该接口。

#### Scenario: 未到期不计入

- **WHEN** 登录人有 2 条到期待办与 3 条未到期任务
- **THEN** 待办数接口返回 2
