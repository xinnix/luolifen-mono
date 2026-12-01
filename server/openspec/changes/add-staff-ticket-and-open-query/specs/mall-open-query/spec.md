## ADDED Requirements

### Requirement: 只读查询端点

`/open/mall/query/*` SHALL 提供五个只读查询端点:`inventory`(库存行)、`transfers`(流转单)、`performance`(售出汇总)、`overview`(速览指标)、`products`(产品字典),全部走开放通道强制验签。数据范围 SHALL 等于「操作人范围解析结果 ∩ 凭据品牌白名单」;请求体 MUST 带操作人 staffUserId,入参中的范围类参数一律忽略。所有端点 SHALL 只读,不得写任何业务表。

#### Scenario: 验签不通过被拒

- **WHEN** 请求缺少签名头或 X-Sign 不匹配
- **THEN** 返回 401 契约错误体(SIGN_INVALID 等),不进入业务逻辑

#### Scenario: 未授权作用域被拒

- **WHEN** 凭据 scopes 不含 `query:inventory` 时调用该端点
- **THEN** 返回 403 契约错误体,即使签名有效

#### Scenario: 品牌交集过滤

- **WHEN** 凭据品牌为品牌 A,操作人所属经销商代理品牌 A 与 B
- **THEN** inventory/performance/products 的行仅含品牌 A

### Requirement: 查询审计

每次只读查询调用 SHALL 落一条审计(凭据 appId、端点、操作人 staffUserId、入参摘要、耗时、返回行数、错误码),失败调用同样落审计。审计 SHALL 只追加、不修改。

#### Scenario: 失败也留痕

- **WHEN** 一次查询因 SCOPE_DENIED 失败
- **THEN** 审计表新增一条记录,错误码为 SCOPE_DENIED

### Requirement: 分页上限

分页查询 SHALL 限制单页行数上限(200),超出按上限截断并在响应中标注 total,防止全量拉取。

#### Scenario: 超大页被截断

- **WHEN** 请求 size=10000
- **THEN** 返回行数不超过 200,total 为真实总数
