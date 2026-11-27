## Context

码包生成为 fire-and-forget 异步事件（`coolEventManager.emit('batch.create')`），序列号区间在事件中无锁读「品牌最后一条产品码」推算。需根治并发重复、支撑 100 万/批、提供进度。

## Goals / Non-Goals

- Goals: 并发批次序列号永不重叠；100 万单批分钟级完成且内存平稳；进度实时可见；失败可落库可见
- Non-Goals: 不改 kit/box 分支行为；不做失败批次自动清理；不引入队列/独立进程

## Decisions

- **Decision: 水位表 + `UPDATE ... SET nextSequence = LAST_INSERT_ID(nextSequence + ?)` 原子预分配**
  - 在 add() 同步阶段分配（先分配后落库批次），事件 handler 直接用批次 `sequenceStart`
  - `LAST_INSERT_ID(expr)` 是会话级快照：即使本方 UPDATE 提交后、读回前有第三方 `+=`，本会话读到的仍是自己那次赋值结果（旧值+qty），`start = end - qty + 1` 无歧义 → 区间永不重叠
  - **必须用 `dataSource.createQueryRunner()` 独占连接**执行 UPDATE 与 `SELECT LAST_INSERT_ID()`——repository.query() 两次调用经连接池不保证同连接，会话语义被破坏（最易被无意改坏的点）
  - 替代方案否决：SELECT FOR UPDATE 事务（需包裹业务事务，重）；Redis INCRBY（多一依赖，Redis 重启丢水位）
- **Decision: 懒初始化 = 先 findOne 查行，缺行才 `INSERT IGNORE`（值 = 码表真 MAX）**
  - 真 MAX 用 `MAX(CONV(SUBSTRING(codeValue,2,6),36,10))`，取代旧「ORDER BY id DESC」的隐含假设
  - 竞态安全：并发双方同时缺行 → 先到者以自己的 base 建行，后到者 INSERT IGNORE 空转、分配 UPDATE 落在先到者写入的行值上 → 区间不重叠；base 只在建行那一次生效是安全性锚点
  - 迁移 SQL 预热生产水位后，懒初始化路径实际不触发（双保险）
- **Decision: bigint 而非 int**：序列号空间 36^6-1≈2.18e9 超 int4 上限 2^31；mysql2 读出为 string，使用处 `Number()`（< 2^53 安全）
- **Decision: 流式分块（5000/块）+ 单条参数化多值 INSERT**
  - 仅本块 ≤5000 对象在内存；45000 占位符 < mysql2 65535 上限；单语句自原子，失败留半批可接受（区间已预分配不被复用）
  - 删除伪事务 SET autocommit/COMMIT（经连接池不保证同连接，形同虚设）
- **Decision: ExcelJS `stream.xlsx.WorkbookWriter` 边插库边写行**，插完 commit 再 zip 加密上传；内存 O(1)
- **Decision: 进度落批次表（progress/progressText）而非 Redis**：现有 page/info 自动带出（EPS），零新接口，列表可直接展示；每块一次主键 UPDATE（100 万=200 次）无压力
- **Decision: 删除一次性 In() 查重**：预分配后数学上不可能重复；`codeValue` 唯一索引保留为水位被脏数据污染时的最终兜底（ER_DUP_ENTRY → status=2）

## Risks / Trade-offs

- 失败批次残留已插入的码（未使用态）→ 与旧代码崩溃行为一致，文档化；水位不回退（烧号，空间 21.8 亿无虞）
- 历史/米多等非标准码会抬高真 MAX 初始水位 → 只烧号不重复
- 上传插件对几十 MB zip 的 OSS 直传超时未验证 → 上线前用真实大包验证一次
- 升级窗口在途批次事件丢失 → 迁移 SQL 提供可选清理语句

## Migration Plan

1. 生产库执行 `server/sql/batch_code_generation_20260920.sql`（幂等）
2. 发后端（新代码兼容：字段纯增量；懒初始化兜底存量品牌）
3. 发前端
4. 回滚：代码可整体回退（旧代码不感知新字段）；水位表保留无害

## Open Questions

- 无
