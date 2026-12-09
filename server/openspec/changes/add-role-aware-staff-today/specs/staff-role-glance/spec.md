## ADDED Requirements

### Requirement: 员工会话身份携带业务身份标识

美丽俱乐部 `POST /api/staff/auth/exchange` 的响应 `staff` 对象 SHALL 包含 `identities` 数组,元素为 `'guide' | 'expert'`,取自影子记录 `staff_accounts.identities`(与票 identities 同源)。会话守卫挂载的 `StaffIdentity` SHALL 同样携带 `identities`,供服务端形态推导;手机号不因 identities 而进入日志或模型上下文。

#### Scenario: 美导换会话

- **WHEN** 一个 adminUserId 关联 user_guide 的员工换会话
- **THEN** 响应 `staff.identities` 为 `["guide"]`

#### Scenario: 店长无业务身份

- **WHEN** 一个门店账号(无 guide/expert 档案映射)换会话
- **THEN** 响应 `staff.identities` 为空数组

### Requirement: 今天页数据速览按形态返回

`GET /api/staff/today` 的 `glance` SHALL 为 `{counts, metrics}`:`counts` 保留原四计数(pendingCount/doneTodayCount/overdueCount/urgentCount);`metrics` 按「形态推导规则」返回 0-4 个指标,元素为 `{key, label, value, delta?, tone?}`,value 为服务端格式化后的展示串。形态推导 SHALL 只用 scope 与 identities:SELF+guide→trainer、SELF+expert→beautician、STORE→manager、DEALER→owner、HQ→不形态化(仅 counts);SELF 下 guide 优先于 expert。

#### Scenario: 店长得到门店速览

- **WHEN** scope=STORE 的店长请求 today
- **THEN** glance.metrics 含本店今日售出、在途单、低库存品种、店内任务完成率四项,counts 仍正常返回

#### Scenario: 美导与美容师在 SELF 下分化

- **WHEN** 两个 SELF 会话,identities 分别为 ["guide"] 与 ["expert"]
- **THEN** 前者 metrics 为 trainer 形态(本月登记业绩、今日待办),后者为 beautician 形态(销售积分余额、本店今日售出、今日待办回访)

### Requirement: 速览的 mono 数据降级

metrics 中的 mono 侧指标 SHALL 经只读签名通道(`/open/mall/query/overview`,操作人范围解析)获取;通道不可用或超时 SHALL 降级为仅本地任务计数,不阻塞 today 响应,`degraded` 字段不因此置真。mono 侧 overview SHALL 新增 `myPerformanceMonth`(仅 SELF_GUID)与 `mySalePoints`(仅 SELF_EXPERT)两字段,其余形态返回 null,范围与品牌口径沿用既有 fail-closed 规则。

#### Scenario: 一物一码不可达

- **WHEN** today 生成时 mono overview 调用超时
- **THEN** today 正常返回,metrics 仅含本地任务计数项

#### Scenario: 越权字段不出现

- **WHEN** scope=STORE 的店长请求 overview
- **THEN** myPerformanceMonth 与 mySalePoints 均为 null

### Requirement: 早报人设按形态

staff_today 场景的早报生成 SHALL 按形态使用对应人设(beautician/trainer/manager/owner 四版;HQ 与未知形态用现有兜底文案),生成输入 SHALL 包含形态与 metrics。模型不可用时的模板降级路径 SHALL 不变。

#### Scenario: 降级不分支

- **WHEN** 模型不可用且形态为 owner
- **THEN** 早报为通用模板文案(含待办数与首条),不因形态而失败

### Requirement: 客户端兼容与工具页过滤

staffapp `normalizeToday` SHALL 按优先级消费 `glance.metrics` → `body.metrics` → glance 四计数(转固定四格),上限 4 条,老形态(仅 counts)SHALL 继续可渲染。工具页 SHALL 按会话身份的 scope+identities 过滤宫格(过滤矩阵见 design §5);形态未知或会话缺失时 SHALL 全量展示——过滤的失败方向必须是多看而不是少看。

#### Scenario: 老服务端新客户端

- **WHEN** meiliclub 回滚到仅返回 counts 的版本,新 staffapp 请求 today
- **THEN** 今天页速览按四计数渲染,页面不报错

#### Scenario: 会话缺失时的工具页

- **WHEN** 商城会话尚未建立或 identities 字段缺失
- **THEN** 工具页展示全部入口,不因角色未知而隐藏功能
