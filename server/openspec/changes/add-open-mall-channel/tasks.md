# Tasks: add-open-mall-channel

> 构建顺序（契约 §3 建议）：凭据 → 签名中间件 → 字典端点 → inspect → verify → claim（claim 最险放最后，前面每步可独立联调）。

## 1. 凭据

- [x] 1.1 契约拷贝：`src/modules/mall/open_mall_contract.ts`（与商城侧 SSOT 逐字一致）+ 新增依赖 `zod@^4.3.5`
- [x] 1.2 实体 `mall/entity/credential.ts`（`open_app_credential`，brandId/appId 唯一）与 `mall/entity/nonce.ts`（`open_app_nonce`，唯一索引 `(appId,nonce)`）
- [x] 1.3 `MallCredentialService`：appId/secret 生成、60s 缓存查询、`add` 生成凭据、`update` 禁改 secret、`info/page` 剥离 secret、`resetSecret` 只展示一次
- [x] 1.4 后台接口 `mall/controller/admin/credential.ts`（CRUD + serviceApis `resetSecret`）
- [x] 1.5 SQL：`server/sql/mall_open_channel_20261130.sql`（三张新表 + 三张字典源表 `(update_time,id)` 索引）

## 2. 签名中间件

- [x] 2.1 纯函数签名校验（`mall/service/sign.ts`：payload 拼装、SHA256、HMAC、timingSafeEqual）
- [x] 2.2 `mall/middleware/open.ts`：`/open/mall/*` 强制链（appId→凭据缓存→时间窗→HMAC→nonce 插入→`ctx.credential`）；`/open/itemcode/*` 按 `module.mall.signMode`（默认 log）
- [x] 2.3 `mall/config.ts`：`signMode` 读 `OPEN_MALL_SIGN_MODE` + `globalMiddlewares` 注册
- [x] 2.4 nonce TTL 定时任务（每 5 分钟清 10 分钟前数据）

## 3. 字典端点

- [x] 3.1 `MallOpenDictService`：游标查询构造（`(updateTime,id)` 平手-break）、`FIND_IN_SET` 品牌过滤、`pageSize+1` 探测 `hasMore`
- [x] 3.2 三类映射：dealers（`isStore`/坐标拆分/level 中文/brandIds 解析/isDeleted 排除）、experts（JOIN dealer 品牌过滤）、products
- [x] 3.3 `mall/controller/open/dict.ts`：`GET /open/mall/dict/{dealers,experts,products}`，错误直写 `ctx.status` + `{error:{code,message}}`

## 4. code.inspect

- [x] 4.1 `MallOpenCodeService.inspect`：`decryptCode` → 查 `item_code` 归属品牌（brandName 兜底查品牌表）→ 返回；不写流水、不预警、不按品牌过滤

## 5. code.verify

- [x] 5.1 复用 `verifyCode`（userId 空）+ `getCodeClaimStatus`，裁剪为契约 `VerifyResult`（canClaim 归一、reports 映射 string[]）
- [x] 5.2 异常映射：404 `NOT_FOUND` / 409 `EXPIRED` / 403 `BRAND_MISMATCH`

## 6. code.claim（最险）

- [x] 6.1 拆分 `claimBuyPointsInTx`：抽 `lockCodeForClaim`/`recheckCodeClaimable`（`ClaimBlockError` 带机器码）/`writeOffCodeInTx`；老路径 lock→recheck→加分→writeOff(channel=member)，行为不变
- [x] 6.2 实体 `itemcode/entity/claim.ts`（`item_code_claim`，claimRequestId 唯一索引、expertBonus JSON）
- [x] 6.3 `MallOpenCodeService.claimCodeInTx`（SERIALIZABLE+原行锁）：品牌校验 → 幂等键查重（422 串码/幂等返回）→ 同码冲突判定（CLAIMED_BY_OTHER/ALREADY_SOLD）→ recheck → writeOff(channel=mall, buyerId=null)
- [x] 6.4 `expertBonus` 计算+持久化（电商+绑定美容师；voucherId=UUID；幂等重试同凭证）
- [x] 6.5 `POST /open/mall/code/claim` 控制器与错误映射

## 7. code.claim.get

- [x] 7.1 按 `claimRequestId`/`claimId` 查询 → 契约 `ClaimStatus`（品牌隔离：非本品牌 404）

## 8. 测试与联调

- [x] 8.1 `server/test/open_mall_handcheck.mjs`：握手、篡改 body、重放 nonce、过期时间戳、未知 appId、跨品牌 403、并发 claim（staging 实测挂 M0）
- [ ] 8.2 jest 测试底座（签名/游标纯函数单测）——M0/M1 挂账（cool 自动路由与 jest 不兼容，仓库现状无 jest 配置）

## 9. 挂账（不在本提案内）

- [x] 9.1 admin「开放通道」独立菜单 + 凭据管理页（`admin/src/modules/mall/views/credential.vue` + `mall/menu.json`；独立于品牌管理页，签发/重置密钥仅显示一次）
- [x] 9.5 授权模型 v2（2026-11-30 用户反馈：凭据不硬性绑定品牌 + 可调用接口设计）——brandIds 白名单（`*`=全部，空=无授权）、scopes 四档（dict:read/code:inspect/code:verify/code:claim，空=无授权）、controller 入口 requireScope（403 SCOPE_DENIED）、授权变更即时失效缓存、管理端多选 UI；见 design.md Decision 16
- [ ] 9.2 staging 部署 + 为 mall 测试实例签发沙箱凭据（罗丽芬配合清单 ②⑤）
- [ ] 9.3 secret 加密存储（随 §6.6 密钥治理）
- [ ] 9.4 退货撤销：`item_code_claim` 置 REVOKED + `claim.revoked` 通知/outbox（另立提案）
