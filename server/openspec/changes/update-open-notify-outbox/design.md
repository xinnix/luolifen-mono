# Design: D3 事件发件箱加固

## Context

拆分方案 §5.4 要求发件箱行写在业务事务里，不走即发即忘事件总线；定制方案 §6.4 规定 `open_notify_outbox`、每分钟重试、1/5/30 分钟与 2/6/24 小时退避、7 次死信、后台手工重发。商城 D1 入站端点 `POST /api/open/itemcode/events` 仍在并行开发，投递失败必须进入重试/死信而不是影响业务。

## Goals / Non-Goals

- Goals: 事务内写行、签名与 claim-revoked 先例对齐、死信可见可重发、首批货事件埋点、EPS 产物同步。
- Non-Goals: 不改 `OUTBOX_EVENT_TYPES` 八条事件名；不新增 `itemcode.*` 命名；不改 meiliclub 仓；不实现商城侧规则引擎；不处理 `stock.warning.resolved`（当前契约没有该类型）。

## Decisions

- Decision: 表重命名为 `open_notify_outbox`，行内保存完整目标 URL；旧表 `mall_event_outbox` 数据由幂等 SQL 复制并保留备份。
- Decision: `emit` 始终落行，凭据/地址缺失只告警，由派发器重试/死信；避免配置缺失或 D1 未上线时静默丢事件。
- Decision: 退避表固定为 `[1,5,30,120,360,1440]` 分钟；404/408/429 视为可重试，其它 4xx 为终态错误直接死信。
- Decision: 签名继续使用 `computeOpenSign`：HMAC-SHA256(secret, appId + `\n` + timestamp + `\n` + nonce + `\n` + SHA256(rawBody))，hex 小写；rawBody 与 axios 发送的字符串逐字节一致。
- Decision: 预警落库与发件箱写入由 `WarningWarningService.createWarning` 统一承担；有业务 queryRunner 时复用，无业务事务时自开本地事务；企业微信通知留在事务外。
- Decision: `isStaging()` 下跳过真实外发并模拟投递成功，遵守 staging 不得把数据带出系统的约束。

## Risks / Trade-offs

- D1 未上线时 404 会在 7 次退避后进死信 → 后台可见并可手工重发；不向业务抛错。
- 凭据 secret 仍明文落库（既有开放通道模型）→ 沿用既有密钥治理挂账，不在 D3 扩大范围。
- 旧表保留作为回滚备份 → 运维确认后再人工 DROP，迁移脚本不删除数据。

## Migration Plan

1. 部署前备份 `mall_event_outbox`，执行 `server/sql/open_notify_outbox_migration.sql`。
2. 发布 server/admin 镜像；本地 `synchronize:true` 会自动建表。
3. 在 cool-admin「开放通道 / 事件发件箱」确认待投递、死信与重发按钮可用。
4. 回滚时恢复旧表数据并切回旧镜像；新表可保留。

## Open Questions

- 无。商城入站规则键由 D1 按同一八条 `OUTBOX_EVENT_TYPES` 对齐。
