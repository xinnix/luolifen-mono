# Change: 新增商城开放通道 /open/mall/*——凭据、签名中间件与七端点（一物一码数据中台化）

## Why

一物一码系统要升级为数据中台：商城（meiliclub，已完成 P1 契约+客户端、P2 字典同步+管理端）及其他外部系统需要凭服务端凭据调用一物一码的字典、验真与核销能力。现有 `/open/itemcode/*` 产线接口无任何签名防护，也不能承载按品牌隔离的数据服务。商城侧的唯一真理源契约
`meiliclub: infra/shared/src/itemcode/open-mall-contract.ts` 与人读版
`meiliclub: docs/dev/luolifen-open-mall-contract.md` §3 已给出 mono 侧实施清单（P3），本提案按其落地。

## What Changes

- 新增 `mall` 模块（开放通道）：
  - 独立凭据表 `open_app_credential`（一品牌一行：`brandId`/`appId`/`appSecret`/`status`，用户拍板：不用 `brand_conf` 加列）+ 防重放 nonce 表 `open_app_nonce`（唯一索引 `(appId, nonce)`）
  - 签名中间件 `OpenSignMiddleware`（全局注册）：`/open/mall/*` 强制校验；现有 `/open/itemcode/*` 先日志模式，开关 `OPEN_MALL_SIGN_MODE=log|enforce|off`（仅作用于产线路径）
  - 字典端点 `GET /open/mall/dict/{dealers,experts,products}`：`(updateTime,id)` 游标分页、按凭据品牌过滤、`hasMore` 翻页
  - 码端点 `POST /open/mall/code/inspect|verify|claim`、`GET /open/mall/code/claim.get`：inspect 只解密查品牌（枢纽路由用，不写流水）；verify 复用 `verifyCode` 写验真流水+窜货预警；claim 幂等核销（`claimRequestId` 幂等键、409 冲突码、复用原锁）；claim.get 补发对账
  - 凭据维护后台接口 `/admin/mall/credential/*`（生成 appId、重置 secret 只展示一次）
- 拆分 `user/service/account.ts` 的 `claimBuyPointsInTx` 为「核销段」与「本地加分段」（定制方案 §6.3）：商城路径只走核销段并复用同一把 `item_code` 行锁（SERIALIZABLE）；会员端老路径两段都走，行为不变，并按 §6.3 同表落 `item_code_claim` 流水（channel=member）
- 新表 `item_code_claim`（核销流水：claimId、码值、渠道、幂等键、会员标识、手机号、积分、状态、品牌、应发美容师奖励凭证）
- 新增依赖 `zod@^4`：契约文件整文件拷贝为 `src/modules/mall/open_mall_contract.ts`（与商城侧 SSOT 逐字一致，双方同步提交）
- 新增 `server/sql/mall_open_channel_20261130.sql`：三张新表 + 三张字典源表 `(update_time,id)` 复合索引（生产人工审 SQL+备份；本地 `synchronize:true` 自动建）
- 新增联调冒烟脚本 `server/test/open_mall_handcheck.mjs`（真签名握手、篡改 body、重放 nonce、过期时间戳、并发 claim）
- 错误语义：HTTP 状态码 + `{ error: { code, message } }` 结构化 body（绕开 cool 异常过滤器的 `{code,message}`+HTTP 200 包装）

## Impact

- Affected specs: mall-open-channel（新能力）
- Affected code:
  - `server/src/modules/mall/**`（新模块：config/middleware/controller/entity/service/dto）
  - `server/src/modules/mall/open_mall_contract.ts`（契约拷贝，zod）
  - `server/src/modules/user/service/account.ts`（`claimBuyPointsInTx` 拆分，抽出 `lockCodeForClaim`/`recheckCodeClaimable`/`writeOffCodeInTx`，老路径行为不变）
  - `server/src/modules/itemcode/entity/claim.ts`（新实体）
  - `server/sql/mall_open_channel_20261130.sql`（新）
  - `server/test/open_mall_handcheck.mjs`（新）
- 复用不改：`itemcode/service/veritylog.ts#verifyCode`、`itemcode/service/batch.ts#decryptCode`、`globalConf/service/conf.ts#isProductCodeExpired`、字典源实体（仅追加复合索引）
- 挂账（M0/M1，不在本提案内完成）：admin 品牌管理页「开放通道凭据」区块（后端接口本期就绪）、jest 测试底座、staging 部署与沙箱凭据签发、退货撤销通知（`claim.revoked`/outbox，见 meiliclub 定制方案 §6.4，另行提案）
- 安全口径：`/open/demo/*` 不在任何鉴权中间件覆盖内的问题属于 §6.6 安全整改清单（P0），本提案不处理
