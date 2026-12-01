# mall-open-channel 能力增量

## ADDED Requirements

### Requirement: 凭据管理

系统 SHALL 提供独立凭据表 `open_app_credential`（2026-11-30 二次调整：多品牌 + 接口作用域授权。字段：brandIds（simple-array 白名单，`*` = 全部品牌，空 = 无授权）、scopes（simple-array，取值 `dict:read`/`code:inspect`/`code:verify`/`code:claim`，空 = 无授权）、appId 唯一、appSecret、status、remark），并提供后台维护接口 `/admin/mall/credential/*`：生成 appId 与 secret、重置 secret（仅当次响应展示）、列表/详情剥离 secret、更新接口禁止直改 secret、授权（brandIds/scopes）变更 SHALL 立即失效验签缓存。授权模型 fail-closed：无显式授权即拒绝。

#### Scenario: 为外部系统签发凭据
- **WHEN** 管理员调用 add 传入 brandIds（可含 `*` 或多个品牌）与 scopes 及备注
- **THEN** 系统生成唯一 appId 与 64 位 hex secret 并落库，响应中返回且不再出现在列表/详情

#### Scenario: 空授权凭据不可用
- **WHEN** 凭据的 brandIds 或 scopes 为空集合
- **THEN** 该凭据签名可通过但任何数据端点返回 403 `SCOPE_DENIED` 或 403 `BRAND_MISMATCH`，不下发任何数据

#### Scenario: 重置 secret
- **WHEN** 管理员调用 resetSecret 传入凭据 id
- **THEN** secret 被替换为新值并仅在本次响应展示，旧 secret 立即失效

### Requirement: 请求签名验证

系统 SHALL 对 `/open/mall/*` 全部请求强制验证签名头 `X-App-Id`/`X-Timestamp`/`X-Nonce`/`X-Sign`：`X-Sign = HMAC_SHA256(secret, appId + "\n" + timestamp + "\n" + nonce + "\n" + SHA256(rawBody))`（hex 小写，GET 对空串取 SHA256）；时间戳窗口 ±300 秒；nonce 10 分钟内不可重复（MySQL `(appId,nonce)` 唯一索引 + TTL 清理）；HMAC 用常数时间比较；校验通过后 SHALL 将 `{appId, brandIds, scopes, credentialId}` 挂到 `ctx.credential`。对现有 `/open/itemcode/*` SHALL 按 `OPEN_MALL_SIGN_MODE`（默认 log）运行：log 只记录不拦截，enforce 同强校验，off 跳过。

#### Scenario: 合法签名通过
- **WHEN** 商城以正确 secret 按契约算法携带四头签名请求 `/open/mall/dict/products`
- **THEN** 请求通过中间件，`ctx.credential.brandIds/scopes` 为该凭据授权集合，业务正常返回

#### Scenario: 重放 nonce 被拒
- **WHEN** 完全相同的请求（同 nonce）在 10 分钟内被再次提交
- **THEN** 返回 HTTP 401 与 `{error:{code:"NONCE_REUSED"}}`

#### Scenario: 篡改 body 被拒
- **WHEN** 请求 body 被修改而签名头不变
- **THEN** 返回 HTTP 401 与 `{error:{code:"SIGN_INVALID"}}`

#### Scenario: 过期时间戳被拒
- **WHEN** `X-Timestamp` 偏离服务器时间超过 300 秒
- **THEN** 返回 HTTP 401 与 `{error:{code:"SIGN_EXPIRED"}}`

#### Scenario: 未知凭据被拒
- **WHEN** `X-App-Id` 不存在或凭据已禁用
- **THEN** 返回 HTTP 401 与 `{error:{code:"UNKNOWN_APP_ID"}}`

#### Scenario: 产线接口日志模式
- **WHEN** `/open/itemcode/*` 收到无签名头请求且 `OPEN_MALL_SIGN_MODE=log`
- **THEN** 请求正常放行，校验结果仅记录日志

### Requirement: 字典端点

系统 SHALL 提供 `GET /open/mall/dict/dealers|experts|products`：排序恒为 `(updateTime asc, id asc)`；支持 `updatedSince`+`cursorId` 游标（`updateTime > since OR (updateTime = since AND id > cursorId)`），不带 `updatedSince` 即全量遍历；`pageSize`（默认 200，上限 500）取 pageSize+1 探测 `hasMore`；响应形状 `{items, hasMore}`，条目形状按契约 `DealerDict`/`ExpertDict`/`ProductDictSchema`；数据范围恒等于凭据品牌集合（fail-closed：含 `*` 不限品牌、空集合恒假不下发任何行，否则按白名单过滤——dealers 按 `brandIds` FIND_IN_SET OR 组合，experts 经所属经销商间接过滤，products 按 brandId IN）。

#### Scenario: 增量翻页到尽
- **WHEN** 商城以 `updatedSince=T&cursorId=N` 连续翻页直到 `hasMore=false`
- **THEN** 每页条目按 `(updateTime,id)` 升序且严格大于上一页游标，无遗漏无重复

#### Scenario: 品牌隔离
- **WHEN** 授权品牌集合为 [A] 的凭据拉取 dealers
- **THEN** 所有条目的 brandIds 包含 A，不出现仅代理品牌 B 的经销商

#### Scenario: 通配授权拉全量
- **WHEN** 授权品牌集合含 `*` 的凭据（数据中台用途）拉取 dealers
- **THEN** 返回全部品牌（软删行除外）的经销商

### Requirement: 码品牌探测（inspect）

系统 SHALL 提供 `POST /open/mall/code/inspect`：解密码（AES-128-CBC base64url，同 `decryptCode`）后仅查询 `item_code_code` 归属品牌返回 `{brandId, brandName}`；SHALL NOT 写验真流水、SHALL NOT 触发预警、SHALL NOT 按凭据品牌过滤（枢纽品牌路由依赖全量返回）。码解密失败或不存在 SHALL 返回 404 `NOT_FOUND`。

#### Scenario: 探测另一品牌码用于路由
- **WHEN** 凭据品牌为 A 的商城对品牌 B 的码调用 inspect
- **THEN** 返回 `{brandId:B, brandName:…}`，且不产生任何验真流水或预警

### Requirement: 验真（verify）

系统 SHALL 提供 `POST /open/mall/code/verify`：复用 `ItemcodeVerifyLogService#verifyCode`（写验真流水、触发窜货预警，userId 为空）与 `getCodeClaimStatus`，返回契约 `VerifyResult` 形状（canClaim/claimBlockReason 按 isSold/isQualityIssue/收货异常挂起/超积分期限归一；`inspectionReports` 映射为 URL 字符串数组）；结果品牌不在凭据授权品牌集合内 SHALL 返回 403 `BRAND_MISMATCH`。

#### Scenario: 正常验真
- **WHEN** 商城对本品牌未售出码调用 verify
- **THEN** 写入一条验真流水，返回 VerifyResult 且 `canClaim=true`、`claimBlockReason=null`

#### Scenario: 已领取码验真
- **WHEN** 对 isSold=1 的码验真
- **THEN** 返回 `canClaim=false` 且 `claimBlockReason` 说明已被领取

### Requirement: 核销（claim）

系统 SHALL 提供 `POST /open/mall/code/claim`：在 SERIALIZABLE 事务内以 `pessimistic_write` 锁定 `item_code` 行（与会员端领取复用同一把锁与复查），完成置已售、扣库存、拆箱、售出快照并写入核销流水 `item_code_claim`（channel=mall、claimRequestId 唯一、memberRef/phone/当时积分/品牌、expertBonus JSON）；会员端老路径 SHALL 拆分为核销段+本地加分段且行为不变（channel=member）。幂等与冲突：同码同 `claimRequestId` 返回同一 `claimId`（含同一 expertBonus 凭证）；同幂等键用于另一码返回 422；同码已被 mall 渠道异会员核销返回 409 `CLAIMED_BY_OTHER`；已核销返回 409 `ALREADY_SOLD`；质量问题 409 `QUALITY_ISSUE`；收货异常挂起 409 `EXCEPTION_PENDING`；超积分期限 409 `EXPIRED`；码品牌不在凭据授权品牌集合内 403 `BRAND_MISMATCH`。响应为契约 `ClaimResult`（claimId、brandId、points、soldAt、expertBonus）。

#### Scenario: 并发核销只成一笔
- **WHEN** N 个并发请求以不同幂等键核销同一未售出码
- **THEN** 恰好一个成功返回 ClaimResult，其余收到 409 冲突；`item_code_claim` 仅一行、`item_code_code.isSold=1`

#### Scenario: 幂等重试
- **WHEN** 同一 `claimRequestId` 在成功后重试
- **THEN** 返回与首次完全相同的 `claimId` 与 `expertBonus.voucherId`，不产生新流水、不重复扣库存

#### Scenario: 跨品牌核销被拒
- **WHEN** 凭据品牌为 A 的请求核销品牌 B 的码
- **THEN** 返回 HTTP 403 `{error:{code:"BRAND_MISMATCH"}}`，无任何写入

### Requirement: 核销查询（claim.get）

系统 SHALL 提供 `GET /open/mall/code/claim.get`：按 `claimRequestId` 或 `claimId` 查询核销流水，返回契约 `ClaimStatus`（claimId、status、points、claimedAt、revokedAt、revokeReason 等）；流水品牌不在凭据授权品牌集合内 SHALL 按 404 `NOT_FOUND` 处理（不泄露存在性）。

#### Scenario: 按幂等键补发查询
- **WHEN** 商城以原 `claimRequestId` 查询
- **THEN** 返回该核销的 ClaimStatus，字段与核销时一致

### Requirement: 接口作用域（scopes）

系统 SHALL 对每个开放端点做接口作用域校验（open controller 方法入口 `requireScope`）：`dict/dealers|experts|products` → `dict:read`、`code/inspect` → `code:inspect`、`code/verify` → `code:verify`、`code/claim` 与 `code/claim.get` → `code:claim`。凭据 scopes 不含对应值 SHALL 返回 403 `SCOPE_DENIED`（契约外附加错误码，design.md 备案）。签名中间件 SHALL NOT 承担 scope 判定（避免 URL→scope 映射与路由漂移）。

#### Scenario: 未授权接口被拒
- **WHEN** 仅授权 `dict:read` 的凭据调用 `POST /open/mall/code/claim`
- **THEN** 返回 HTTP 403 `{error:{code:"SCOPE_DENIED"}}`，不进入业务逻辑

### Requirement: 错误语义

开放通道所有端点 SHALL 以 HTTP 状态码表达成败，错误响应体恒为 `{error:{code,message}}`；SHALL NOT 被 cool 异常过滤器改写为 `{code,message}` + HTTP 200。成功响应 SHALL 为契约裸形状（无 `{code,data}` 包装）。

#### Scenario: 业务冲突的机器可读错误
- **WHEN** claim 命中已被他人核销的码
- **THEN** 响应为 HTTP 409 且 body 恰为 `{error:{code:"CLAIMED_BY_OTHER",message:…}}`
