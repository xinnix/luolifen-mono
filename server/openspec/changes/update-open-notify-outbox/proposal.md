# Change: D3 事件发件箱加固与货事件埋点

## Why

M1 已有一版发件箱，但表名、目标字段、死信时间、退避表和后台维护入口未按定制方案 §6.4 / 拆分方案 §5.4 收口；部分埋点仍经即发即忘事件总线，预警行与发件箱行没有同事务保证。D3 把发件箱改成可靠的 `open_notify_outbox`，补齐后台筛选/重发与首批货事件事务性埋点。

## What Changes

- 实体表改为 `open_notify_outbox`，新增 `target`（完整事件端点 URL）与 `deadLetterTime`，提供幂等迁移 SQL 从 `mall_event_outbox` 复制旧行。
- 发件箱行与业务写同一 `queryRunner`；无业务事务的预警由 `WarningWarningService.createWarning` 自开本地事务保证预警行与发件箱行同生共死，不再经 `warning.create` 事件总线写发件箱。
- 派发器每分钟扫描，按 1/5/30 分钟、2/6/24 小时退避，7 次失败或非重试型 4xx 进死信；staging 拦截真实外发请求。
- 复用开放通道凭据和 `computeOpenSign`（与 claim-revoked 入站先例同一套 HMAC），投递到 `POST /api/open/itemcode/events`，事件 id 幂等。
- 保留既有八条 `OUTBOX_EVENT_TYPES`，不改 mono 契约；首批六条货事件映射为 `transfer.dispatched` / `transfer.confirmed` / `transfer.revoked` / `transfer.exception_reported` / `return.registered` / `stock.warning_created`，并保留 `transfer.near_auto_confirm` 与 `transfer.exception_resolved`。
- 新增 cool-admin 事件发件箱列表页（状态/类型筛选 + 死信手工重发），重新生成 `admin/build/cool/eps.json` 与 `eps.d.ts`。
- 新增 Jest 单测覆盖幂等、退避/死信、staging 拦截、事务内写行与埋点静态约束。

## Impact

- Affected specs: `open-notify-outbox`（新增）
- Affected code: `server/src/modules/mall/**`、`server/src/modules/warning/**`、`server/src/modules/inventory/**`、`server/src/modules/itemcode/**`、`server/src/modules/user/service/account.ts`、`admin/src/modules/mall/**`、`admin/build/cool/eps.*`
- Affected database: 新表 `open_notify_outbox`；迁移脚本 `server/sql/open_notify_outbox_migration.sql`
- Non-breaking: 不修改 `OUTBOX_EVENT_TYPES` 的八条事件名；D1 入站未就绪时投递失败进入重试/死信是预期行为
