## ADDED Requirements

### Requirement: 签票接口

staff 模块 SHALL 提供 `POST /app/staff/ticket`(员工 token 鉴权):校验员工与管理账号均启用后,解析范围与品牌,签发员工票并返回 `{ ticket, mall: { baseUrl, brandId, brandName } }`。美丽俱乐部地址取品牌配置 `mallBaseUrl`,未配置 SHALL 报业务错误提示先配置。

#### Scenario: 真员工票

- **WHEN** 持有效员工 token 的门店账号调用签票接口
- **THEN** 返回的票 org.dealerId 为其门店、scope=STORE,且 mall.baseUrl 为该品牌配置的商城地址

#### Scenario: 停用账号被拒

- **WHEN** staff_staff 或其 admin 账号已被禁用时调用签票接口
- **THEN** 返回业务错误,不签发票

### Requirement: 票签名与有效期

票 SHALL 为 HMAC-SHA256 签名的紧凑结构,密钥 SHALL 复用该品牌开放通道凭据的 appSecret,且签名串 SHALL 加 `staff-ticket:v1` 版本前缀与请求签名域分离。票 SHALL 含 jti(随机防重放)与 120 秒有效期;iss 为本仓凭据 appId,aud 为美丽俱乐部凭据 appId。签票前 SHALL 校验凭据启用且 scopes 含 `staff:ticket`(fail-closed)。

#### Scenario: 票验签通过且不可重放为请求签名

- **WHEN** 美丽俱乐部用同一 secret 以 `staff-ticket:v1` 前缀验票
- **THEN** 验签通过;同一票串按请求签名算法验签 SHALL 失败(域分离)

#### Scenario: 篡改失效

- **WHEN** 票串任意一字节被修改后验签
- **THEN** 验签失败

#### Scenario: 凭据未授权时拒签

- **WHEN** 品牌凭据被禁用或其 scopes 不含 `staff:ticket`
- **THEN** 签票接口返回业务错误,不产票

### Requirement: 签票限流

签票接口 SHALL 对同一 staffUserId 限流(每分钟最多 10 次),超限返回业务错误,防止客户端异常循环刷票。

#### Scenario: 循环刷票被限

- **WHEN** 同一员工 1 分钟内第 11 次调用签票
- **THEN** 返回限流错误,第 12 次仍被拒,下一分钟恢复
