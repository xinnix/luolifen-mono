## 1. OpenSpec

- [x] 1.1 提案、设计、任务与 spec delta 就绪，`openspec validate update-open-notify-outbox --strict` 通过

## 2. server:实体与迁移

- [x] 2.1 `OpenNotifyOutboxEntity` 落在 `open_notify_outbox`，含 eventId/type/payload/target/targetAppId/status/retryCount/nextRetryTime/deadLetterTime/lastError/关联字段
- [x] 2.2 `server/sql/open_notify_outbox_migration.sql` 幂等建表、补列/补索引并复制 `mall_event_outbox` 旧行

## 3. server:事务内埋点

- [x] 3.1 `MallOutboxService.emit` 解析品牌凭据与 `brand_conf.mallBaseUrl`，行内保存完整事件端点；有 `queryRunner` 时同事务写行
- [x] 3.2 流转单发出/签收/撤销、异常上报/处理完成、退货登记均在既有业务事务内写发件箱
- [x] 3.3 `WarningWarningService.createWarning` 成为预警落库 + 发件箱唯一入口；库存/扫码/验真/账户调用方改为直接调用，并移除活跃 `warning.create` 事件总线发报
- [x] 3.4 `transfer.near_auto_confirm` 每日扫描与 `transfer.exception_resolved` 保留既有埋点；不硬造新事件名

## 4. server:派发器与契约

- [x] 4.1 每分钟扫描待投递行；按 1/5/30 分钟、2/6/24 小时退避，7 次失败进死信；非重试型 4xx 直接死信，404 留给 D1 上线
- [x] 4.2 POST `{mallBaseUrl}/api/open/itemcode/events`，body 含 eventId/type/payload/occurredAt；签名头沿用 `computeOpenSign` 与开放通道凭据
- [x] 4.3 `isStaging()` 拦截真实外发，只记日志并模拟投递成功
- [x] 4.4 死信服务方法只重置死信行为待投递；已投递事件保持幂等

## 5. cool-admin 与 EPS

- [x] 5.1 新增只读后台控制器 `serviceApis: redeliver`，菜单注册事件发件箱页面与手工重发权限
- [x] 5.2 新增 `admin/src/modules/mall/views/outbox.vue`，状态/类型筛选、死信时间与手工重发按钮
- [x] 5.3 本地后端临时 8031 实例刷新 `admin/build/cool/eps.json` / `eps.d.ts`；`server/src/entities.ts` 由 `cool entity` 重新生成（无差异）

## 6. 验证

- [x] 6.1 `pnpm build`、`pnpm test -- --runTestsByPath test/open_notify_outbox.spec.ts` 通过
- [x] 6.2 `admin pnpm build` 通过；staffapp 构建拉取 EPS 后无差异（新增控制器仅影响 admin EPS）
- [x] 6.3 新增 Jest 用例覆盖 HMAC/目标端点、同事件幂等、queryRunner 回滚、退避与死信、4xx 死信、staging 拦截、手工重发、埋点事务性静态约束
- [x] 6.4 PR 开到 `next`，检查 CI 与 review，保留功能分支，建议 merge commit 合入
