# Design: 员工票、范围解析与只读查询通道

## 1. 范围解析(staff/service/scope.ts)

输入 staff_staff.id(签票/员工路由)或 staffUserId(只读查询的操作人,来自请求体)。解析链:

```
staff_staff.adminId → base_sys_user(status 校验)
  → dealer_dealer(dealerId):level===0 或无上级 → 总部;isStore===1 → 门店
  → user_guide / user_expert 按 adminUserId 反查(账号映射)
```

判定顺序(拆分方案 §3.3):`HQ → SELF(guide)→ SELF(expert)→ STORE → DEALER`。输出:

```ts
{
  scopeType: 'HQ' | 'DEALER' | 'STORE' | 'SELF_GUID' | 'SELF_EXPERT',
  adminId, staffUserId, dealerId, dealerName, isStore,
  dealerPath: number[],   // 总部→…→本级,经销商链(DLR 看本级+下级用)
  guideId?, expertId?,    // 业务身份外键
  brandIds?: number[],    // 所属经销商代理的品牌
}
```

经销商链怎么求:dealer 表 `parentId` 逐级上溯(无外键,循环查询,层数有限);结果与 scope 一起做 60 秒进程内缓存(key=staffUserId)。「店长」判定按角色标签而非中文名(实施提示 §11):范围类型不区分店长/操作员,都算 STORE/DEALER,权限细节留给后续路由白名单。

总部判定注意默认层级是 1(实施提示 §11):用 `level===0 || !parentId`,不用 `dealerId===1` 单判。

## 2. 员工票(staff/service/ticket.ts)

- 票结构按拆分方案 §3.2:`{ v:1, iss, aud, jti, iat, exp, brand, staff:{extId, adminExtId, name, phone}, org:{dealerId, name, isStore, path}, roles, identities, scope }`。
- **密钥与域分离**:取目标品牌的 `open_app_credential.appSecret`(与请求签名同一把),签名串加版本前缀 `staff-ticket:v1\n` 再 HMAC-SHA256——票不能被重放为请求签名,反之亦然。签票前校验凭据存在且启用、scopes 含 `staff:ticket`(fail-closed)。
- `iss`= 本仓凭据 appId,`aud` = 美丽俱乐部凭据 appId(取同品牌、remark 标注「美丽俱乐部」的凭据;找不到时签票报配置错误)。`jti` 随机 uuid,由商城侧防重放,本仓不管。
- `exp = iat + 120s`。`roles` 取 base_sys_user 关联角色标签(base_sys_role.name),供商城侧区分店长/操作员。
- **商城地址**:`brand_conf` 新字段 `mallBaseUrl`(后台可配);签票返回 `{ ticket, mall: { baseUrl, brandId, brandName } }`。未配置时报 CoolCommException 提示先配置。
- 校验:员工 token 有效、staff_staff 与 admin 账号均启用;手机号取 staff_staff.phone(账号映射的前提,为空时 identities 为空、scope 落到 STORE/DEALER 兜底)。
- 限流:同 staffUserId 每分钟最多 10 次签票(内存计数即可,防客户端死循环刷票)。

## 3. 只读查询(/open/mall/query/*)

- 挂在现有 `OpenSignMiddleware` 强制验签之下(`/open/mall/*` 已无开关);`ctx.credential` 带凭据与品牌白名单。
- **scopes fail-closed**:mall/config.ts 的 scopes 枚举扩为 `dict:read, code:*, query:inventory, query:transfers, query:performance, query:overview, query:products, staff:ticket`;controller 每个端点校验 `credential.scopes` 含对应值。
- 请求体:`{ staffUserId: number, ...filter }`(操作人必填);服务端用 scope service 解析操作人范围,入参中的任何 dealerId 一律忽略(防越权),范围外查询直接 403 `SCOPE_DENIED`(契约错误体)。
- 端点与返回(均分页,≤200/页):
  - `inventory`:当前范围的库存行(产品名/货号/品牌/现存量/预警值),过滤品牌=凭据品牌交集
  - `transfers`:流转单列表(状态/类型/双方/时间),收货或发货视角按范围
  - `performance`:sold_records 汇总(按时间/经销商/产品维度,范围=操作人可见经销商 ∩ 凭据品牌)
  - `overview`:速览指标(待收货数/在途数/预警商品数/本月退货数),复用现有查询口径
  - `products`:产品字典(name/catNumber/brand/卖点占位)
- **审计**:`open_mall_query_log`(凭据 appId、端点、操作人 staffUserId、入参摘要、耗时 ms、返回行数、错误码);controller 出口统一记,失败也记。

## 4. 事件发件箱(mall 模块内)

- 表 `mall_event_outbox`:`{ eventId(唯一), type, payload(json), targetAppId, status(0待投递/1已投递/2死信), retryCount, nextRetryTime, lastError, relatedType, relatedId }`。
- **写行时机**:与业务同一事务(queryRunner 传入时用 queryRunner.manager.insert;无事务上下文的调用点紧跟业务写之后立即 insert)。不走 CoolEventManager(即发即忘)。
- **投递**:schedule 每分钟捞 `status=0 且 nextRetryTime<=now` 的行,POST 目标商城 `POST /api/open/itemcode/events`(契约 §6.1 验签:同签名协议,appId/nonce/timestamp 头 + X-Sign),按指数退避(1/2/4/…分钟,上限 1 小时)重试 7 次后置死信;投递成功置 1。事件 id 幂等:同 eventId 已投递则跳过。
- **埋点(M1,货的事件)**:

| 事件 type | 埋点 | payload 要点 |
| --- | --- | --- |
| `transfer.dispatched` | outBound 提交后 | 单号、from/to dealer、品数 |
| `transfer.confirmed` | confirmTransfer 人工分支 + schedule 自动确认分支 | 单号、to dealer、确认方式 |
| `transfer.near_auto_confirm` | 新每日扫描(流转中且距自动确认 ≤2 天) | 单号、预计时间 |
| `transfer.revoked` | revokeOutBound | 单号 |
| `transfer.exception_reported` | reportException | 单号、异常类型 |
| `transfer.exception_resolved` | resolveException | 单号 |
| `return.registered` | createReturn | 退货单、门店、是否质量问题 |
| `stock.warning_created` | 预警落库后(紧挨写行) | dealer、product、类型 |

  目标商城 targetAppId = 该品牌的美丽俱乐部凭据 appId;找不到时不建行、记 warn(事件收件方未接入)。
- 死信后台重发接口本轮先提供 service 方法,管理页面后续补。

## 5. staffapp 会话助手(cool/service/mall.ts)

- 状态:`{ mallBaseUrl, staffTicket已换会话, mallToken, expireAt }`,storage 持久化(换设备重新签票即可,不敏感)。
- 流程:`ensureSession()`——有未过期 mallToken 直接用;否则调 `service.staff.info.ticket()` 拿票 → POST `{mallBaseUrl}/api/staff/auth/exchange` → 存 token。并发调用合并为一次(共享 promise)。
- 请求封装 `mallRequest(path, body)`:带 `Authorization: Bearer <mallToken>`;401/会话失效时自动重签重试一次,仍失败抛错给上层提示「服务暂不可用」。
- 登录成功后(`finishLogin` 处)`ensureSession()` 异步触发,失败静默(不影响登录);切换账号/登出清状态。
- meiliclub 侧接口未就绪时,该层不生效(签票可通,换会话 404 时静默保留状态),不影响现有功能。

## 6. 风险与对策

- **凭据 secret 明文存储**(实体注释已挂账密钥治理):员工票复用同一把,风险不新增;签名串域分离防重放。
- **操作人 staffUserId 由请求体传入**:只读接口是服务端对服务端,凭据已验签;staffUserId 只是范围主体,伪造也只能缩小到「冒充他人看数据」,审计留痕可追;商城侧 agent 的身份来自员工票,不由客户端传。
- **发件箱无接收方**:meiliclub 未就绪时事件行会重试后进死信——正常路径;验收以「行落库、重试、死信状态正确」为准。
- **adminUserId 回填质量**:按手机号匹配,多账号同手机号时以 admin 的 dealer 与 guide.dealerId 一致者优先;SQL 幂等,后台可人工指认修正。
