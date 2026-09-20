# Change: 码包生成改造——序列号原子预分配、单批上限提至 100 万、生成进度展示

## Why

码包生成存在并发缺陷：序列号区间在异步事件中通过无锁读「该品牌最后一条产品码 + 1」计算，同品牌两批次并发创建会分配到相同区间，撞 `codeValue` 唯一索引后批次永久卡在「生成中」（status=2 全仓无人写），且可能留下半批脏码。同时单批上限 99999 的实现（全量内存数组、一次性 In() 查重、非流式 Excel、伪事务）无法支撑业务要求的 100 万量级；生成过程无进度反馈，前端进度条为死代码。

## What Changes

- 新增品牌序列号水位表 `item_code_brand_sequence`：批次创建（add）同步阶段用 `UPDATE ... LAST_INSERT_ID(nextSequence + qty)` 原子预分配序列号区间，写入批次新字段 `sequenceStart`——根治并发重复，删除全量 In() 查重与按 id DESC 推序列号的旧逻辑
- 批次表新增 `sequenceStart`（bigint）、`progress`（0-100）、`progressText`（进度/失败摘要）字段
- 生码事件 handler 重写为流式分块（5000/块）：即生成即插库即写 Excel（`ExcelJS.stream.xlsx.WorkbookWriter`），删除伪事务（SET autocommit/COMMIT）；整体 try/catch，失败置 status=2 + progressText
- 单批生码上限 99999 → 1000000（前端校验/文案 + 后端校验）
- 前端列表新增「进度」列（el-progress + progressText），3 秒轮询原位刷新（`Table.setData`，不走 Crud.refresh），完成/失败 ElMessage 提示，离开页面清理定时器
- 新增迁移 SQL（生产建表 + 存量水位初始化），更新数据字典
- 提供 design.md 记录 LAST_INSERT_ID 会话语义、懒初始化竞态推演等技术决策

## Impact

- Affected specs: batch-code-generation（新能力）
- Affected code:
  - `server/src/modules/itemcode/entity/batch.ts`、`entity/sequence.ts`（新增）
  - `server/src/modules/itemcode/service/batch.ts`（add 预分配 + generateExcel 拆分）
  - `server/src/modules/itemcode/event/batch.ts`（handler 重写）
  - `server/sql/batch_code_generation_20260920.sql`（新增）
  - `admin/src/modules/itemcode/views/batch.vue`
  - `数据字典.md`
