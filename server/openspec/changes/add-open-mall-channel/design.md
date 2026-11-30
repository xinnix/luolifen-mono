# Design: add-open-mall-channel

## Context

商城侧（meiliclub）已按契约 `open-mall-contract.ts`（zod SSOT）完成客户端、字典同步与管理端；本仓提供 `/open/mall/*` 服务端实现。契约要点：HMAC-SHA256 签名头（±5 分钟窗、nonce 10 分钟防重放）、凭据一品牌一套、错误为 HTTP 状态码 + `{error:{code,message}}`、字典 `(updateTime,id)` 游标、claim 幂等。mono 侧工程约束：Cool-Admin 8.x、禁外键、Controller 薄、`@CoolTransaction` 事务、中文注释。

## Goals / Non-Goals

- Goals：凭据表+中间件+7 端点可联调；`claimBuyPointsInTx` 拆分且老路径零行为变化；退出标准=契约 §3「P3 出口标准」
- Non-Goals：admin 品牌页凭据区块（接口就绪，UI 挂账）、jest 底座（挂账）、staging 部署（挂账）、`claim.revoked` 通知/outbox（另立提案）、`/open/demo/*` 安全整改、限流 429

## Decisions

1. **契约同步方式：zod 依赖 + 整文件拷贝。** 契约文件自述"只依赖 zod，可整文件拷贝"，拷贝到 `src/modules/mall/open_mall_contract.ts` 并与商城侧逐字一致（`zod@^4.3.5` 对齐商城侧版本）；服务端入参校验直接用契约 schema（GET 查询参数先 `Number()` 归一再 parse）。替代方案（hand-rolled DTO 校验）会造成双份口径漂移，否决。
2. **路由布局：`mall` 模块 + `controller/open/{dict,code}.ts`。** Cool 自动前缀规则（目录反向拼接+插模块名）恰好产出 `/open/mall/dict/*` 与 `/open/mall/code/*`，与契约端点逐字一致（参照 `itemcode/controller/open/kit.ts` → `/open/itemcode/kit/bind`）。自定义 `@Get/@Post` 方法返回值**不会被** `BaseController.ok()` 包 `{code,data}`（包装只作用于 CRUD 自动方法与 serviceApis），成功响应即契约裸形状。
3. **错误响应：绕开 cool 异常过滤器。** `CoolExceptionFilter` 把任何异常吞成 `{code,message}` + HTTP 200，且在根中间件内执行——签名中间件与 controller 的 try/catch 均无法捕获。因此 service 抛类型化 `OpenChannelError(status, code, message)`，open controller 统一 catch 后**直接写** `ctx.status` 与 `{error:{code,message}}`；未知异常记日志后回 500 `INTERNAL_ERROR`（不泄露内部信息）。
4. **签名中间件：全局注册、bodyParser 之后运行。** 照 `user/middleware/app.ts` 写法，经 `mall/config.ts` 的 `globalMiddlewares` 注册。`koa-bodyparser@4.4.1` 自带 `ctx.request.rawBody`（json 请求）；GET/无 body 对空串取 SHA256。HMAC 比较用 `crypto.timingSafeEqual`。凭据查询经 `MallCredentialService` 带 60s 缓存（midwayCache）。
5. **校验链顺序（对契约的偏离，需同步商城侧知悉）：时间窗 → HMAC → nonce 插入。** 契约 §3.2 写的是「nonce 插入 → 重算 HMAC」，该顺序允许只知 appId 的攻击者用垃圾请求灌满 nonce 表（消耗合法客户端的 nonce 空间）。调整为先验签再插 nonce：唯一索引冲突仍是 `NONCE_REUSED`，防重放语义不变（重放请求签名必然合法，插入时冲突拦截），对外可见行为无差异。**对外错误码与契约一致，仅内部顺序不同。**
6. **模式开关：`module.mall.signMode`，默认 `log`。** 由 `mall/config.ts` 读 `process.env.OPEN_MALL_SIGN_MODE`（`.env` 经 `src/comm/load-env.ts` 加载），取值 `log|enforce|off`，**仅作用于 `/open/itemcode/*`**；`/open/mall/*` 恒为 enforce（无关闭开关，契约铁律）。log 模式下无签名头的请求静默放行，带签名头的校验并记录结果。
7. **`inspect` 不做品牌过滤（对"数据范围恒等于凭据品牌"的例外，需拍板确认）。** inspect 的唯一用途是枢纽品牌路由（商城扫码后按码的品牌路由到对应凭据），它只返回 `{brandId, brandName}` 两字段，不含业务数据；若按凭据品牌过滤则路由功能失效。verify/claim/claim.get/字典 全部严格执行品牌隔离。
8. **claim 两段拆分（定制方案 §6.3）。** 从 `claimBuyPointsInTx` 抽出公共段，均在 SERIALIZABLE 事务 + `pessimistic_write` 行锁内：
   - `lockCodeForClaim(queryRunner, code)`：锁 `item_code` 行，码不存在抛「无效的积分码」
   - `recheckCodeClaimable(locked)`：锁内复查 isSold/exceptionPending/isQualityIssue，抛 `ClaimBlockError`（`CoolCommException` 子类，携带机器码，老路径消息不变）
   - `writeOffCodeInTx(queryRunner, locked, opts)`：置已售+扣库存+拆箱+售出快照+写 `item_code_claim` 行
   - 会员端老路径：lock → recheck → `awardUserPointsInTx`（本地加分段）→ writeOff（channel=member）——与原实现步骤一致（原顺序为先加分后置售，保持不变），仅多一条核销流水（§6.3「每次核销一行」，渠道枚举含会员端）
   - 商城路径 `MallOpenCodeService.claimCodeInTx`：lock → 品牌校验 → 幂等键查重 → 同码已核销判定 → recheck → writeOff（channel=mall）
9. **claim 幂等/冲突语义矩阵**：
   | 场景 | 结果 |
   | ---- | ---- |
   | 同码 + 同 `claimRequestId` | 幂等返回同一 `claimId` 与原 `expertBonus`（凭持久化的 expertBonus JSON） |
   | 同 `claimRequestId` 用在另一码上 | 422 `CLAIM_REQUEST_MISMATCH`（契约外附加码，防幂等键串码） |
   | 同码已核销（mall 渠道）+ 同 `memberRef` | 409 `ALREADY_SOLD` |
   | 同码已核销（mall 渠道）+ 异 `memberRef` | 409 `CLAIMED_BY_OTHER` |
   | 同码已核销（member 渠道或无流水行） | 409 `ALREADY_SOLD`（不跨渠道比较 memberRef） |
   | 收货异常挂起 | 409 `EXCEPTION_PENDING`（契约枚举外附加码，诚实优于误导） |
   | 码品牌 ≠ 凭据品牌 | 403 `BRAND_MISMATCH`（锁内权威校验 + 锁外快速失败） |
   | 超积分期限 | 409 `EXPIRED`（事务外预检，与会员端路径同口径） |
10. **商城核销的本地方位字段约定：`buyerId=null`。** 商城会员在本仓无本地用户；`item_code_code.buyerId`、售出快照 `buyerId`、拆箱 `unpackOperatorId` 置空，拆箱 `unpackOperatorName='商城核销'`，审计信息由 `item_code_claim.memberRef/phone` 承载。
11. **`expertBonus` 随 claim 行持久化。** 电商产品 + 传入 `boundExpertExternalId` 时计算应发销售积分，`voucherId` 用随机 UUID，连同数额/手机号存入 `item_code_claim.expert_bonus`（simple-json）——幂等重试必须返回同一凭证，否则商城会重复入账。美容师不存在/非电商/未传绑定 → `expertBonus=null`。一物一码只留凭证不本地发分（商城按凭证入账，§6.3）。
12. **verify 复用与异常映射。** 复用 `ItemcodeVerifyLogService#verifyCode`（userId 传空：写流水身份快照为空，窜货预警/流水语义不变）+ `getCodeClaimStatus`；`canClaim` 由 isSold/isQualityIssue/exceptionPending/超期限归一计算，`claimBlockReason` 给中文原因。异常映射：解密失败/码不存在 → 404 `NOT_FOUND`；「该码已失效」（未收箱）→ 409 `EXPIRED`；结果品牌 ≠ 凭据品牌 → 403 `BRAND_MISMATCH`；`inspectionReports` 由 `{name,url}[]` 映射为契约的 `string[]`。
13. **字典口径。** dealers 排除 `isDeleted=1`；`level` 数字经 dict 映射为中文（总部/地区/门店）；`brandIds`（simple-array）`FIND_IN_SET` 过滤 + 输出全量解析；坐标 `[lat,lng]` 拆 `latitude/longitude`（非法/缺失 → null）；experts 经 `JOIN dealer_dealer` 间接品牌过滤，`dealerExternalId`=源 `dealerId`；products 按 `brandId` 过滤。三表补 `(update_time,id)` 复合索引（游标排序）；varchar `updateTime` 字典序=时间序（`transformerTime` 固定格式，与契约 `SOURCE_TIME_PATTERN` 一致）。**删除感知**：软删行不再下发，mall 侧以全量校对+status 停用兜底（契约 status 透传）。
14. **secret 存储与暴露面。** HMAC 需原始 secret → 明文落库（加密存储挂账，与 §6.6 密钥治理一起做）；`page`/`info` 在 service 层剥离 `appSecret`，secret 只在生成/重置响应中出现一次；日志永不打印 secret。`update` 接口禁止直改 `appSecret`（只能走 resetSecret）。
15. **nonce 表 TTL。** 每请求 insert，`(appId,nonce)` 唯一索引，`ER_DUP_ENTRY` → `NONCE_REUSED`；定时任务每 5 分钟删除 10 分钟前数据（createTime varchar 字典序比较）。
16. **授权模型 v2：多品牌 + 接口作用域（2026-11-30 二次调整，推翻"一品牌一套"）。** 需求变化：外部系统（数据中台场景）一个凭据可能要访问多个品牌数据，且要按系统授予可调用接口集合。落地：`open_app_credential.brandId`（单值唯一）→ `brandIds`（simple-array 白名单，`*` = 全部品牌）；新增 `scopes`（simple-array：`dict:read`/`code:inspect`/`code:verify`/`code:claim`）。**fail-closed**：brandIds/scopes 空集合 = 无任何授权（不用"空=全部"的隐式语义，避免忘配即全开）；`*` 是显式通配。scope 校验放在 open controller 方法入口 `requireScope`，不做中间件 URL→scope 映射（避免与路由漂移）；`ctx.credential` 形状变为 `{appId, brandIds, scopes, credentialId}`。授权变更（update）主动失效验签缓存，立即生效。新错误码 403 `SCOPE_DENIED`（契约外，随 Decision 9 一并知会商城侧）。管理端签发/编辑页品牌多选 + 接口勾选，默认接口全选（fail-closed 下漏勾会直接不可用）。幂等：同一品牌可被多个凭据覆盖（不同系统不同 scope），brandId 唯一索引删除。

## Risks / Trade-offs

- **老路径回归**：拆分必须保持 `addUserPointsByCode` 行为零变化（响应、异常消息、并发语义）→ 拆分保持原步骤顺序；staging 并发实测脚本验证「同码并发只成一笔」
- **rawBody 依赖 koa-bodyparser 行为**：已核实 4.4.1 写 `ctx.request.rawBody`；握手脚本实证。若未来升级框架导致丢失，签名全部失败（快速暴露，不会静默放行）
- **非法 JSON**：bodyParser 先于签名中间件抛错，返回 cool 包装体而非契约错误体。商城客户端恒发合法 JSON，可接受（design 备案）
- **中间件链序**：自定义全局中间件实证晚于 bodyParser（`BaseLogMiddleware` 读 body 正常）；握手脚本复核
- **member 渠道核销流水增量**：老路径每次核销多一行 insert（同事务，量级可控），换取退货撤销可区分渠道

## Migration Plan

1. 部署前人工审 `sql/mall_open_channel_20261130.sql` + 备份；在 RDS 执行（本地/`synchronize:true` 环境自动建表，可跳过）
2. 发版后后台为 mall 测试实例签发沙箱凭据（暂用 `/admin/mall/credential/add`，UI 挂账）
3. 商城侧平台参数组 `itemcode` 配置 API 地址/AppId/Secret/品牌 ID；跑 `test/open_mall_handcheck.mjs` 过 P3 出口标准
4. 回滚：新模块独立，摘除 `globalMiddlewares` 注册与 mall 模块即可回滚；`claimBuyPointsInTx` 拆分为纯重构，回滚=revert 提交

## Open Questions（本提案内已按默认值落地，可推翻）

- 校验链顺序偏离（Decision 5）——默认采用先验签后插 nonce
- inspect 不做品牌过滤（Decision 7）——默认不过滤（路由语义）
- `EXCEPTION_PENDING`/`CLAIM_REQUEST_MISMATCH`/`SCOPE_DENIED` 三个契约外错误码（Decision 9/16）——默认采用
- 授权模型 v2 多品牌 + scopes（Decision 16，推翻"一品牌一套"）——默认 fail-closed + `*` 显式通配；brandIds 空集合恒假
- 软删经销商不再下发（Decision 13）——默认排除，删除感知靠全量校对
- secret 明文 + 加密挂账（Decision 14）——默认明文
