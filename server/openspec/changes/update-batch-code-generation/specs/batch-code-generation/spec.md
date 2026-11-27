## ADDED Requirements

### Requirement: 序列号原子预分配

系统 SHALL 在批次创建（add）的同步阶段，通过品牌序列号水位表 `item_code_brand_sequence` 以单条 `UPDATE ... LAST_INSERT_ID(nextSequence + 数量)` 原子分配本次生码的序列号区间，并将区间起点写入批次记录 `sequenceStart`；生码事件 MUST 直接使用该预分配区间，不得再次读取码表推算序列号。

#### Scenario: 同品牌两批次并发创建

- **WHEN** 同一品牌同时创建两个生码批次（数量各 50000）
- **THEN** 两批次分配到的序列号区间互不重叠且首尾相接，生成完成后码表该品牌无重复 `codeValue`

#### Scenario: 品牌首次生码（水位懒初始化）

- **WHEN** 品牌在水位表中无记录时发起生码
- **THEN** 系统以该品牌存量产品码序列号真最大值（36 进制数值 MAX）为基准建行后分配，新区间与存量码不重叠；并发下重复建行被唯一键吞并、分配仍不重叠

### Requirement: 单批生码上限 100 万

系统 SHALL 将单批生码数量上限从 99999 提升至 1000000，前后端校验一致。

#### Scenario: 超上限提交

- **WHEN** 提交生码数量大于 1000000
- **THEN** 后端拒绝并返回明确错误；前端表单与提交拦截同步限制

### Requirement: 大批量流式生成

生码事件 SHALL 以 5000 条为块流式处理：分块生成码值、参数化多值 INSERT 入库、流式写入 Excel（`ExcelJS.stream.xlsx.WorkbookWriter`），不得将全量码值持有于内存，不得使用跨语句的 SET autocommit/COMMIT 伪事务。

#### Scenario: 生成 100 万码

- **WHEN** 单批生成 1000000 个码
- **THEN** 生成完成且 Node 进程内存不随生成进度线性增长；导出 zip 解压后行数为 1000001（含表头）

### Requirement: 生成进度与失败落库

系统 SHALL 在批次表记录生成进度（progress 0-100 与 progressText 阶段说明），生码事件全程受 try/catch 保护，失败时 MUST 将批次置为 status=2 并写入失败摘要；前端列表 SHALL 展示生成中批次的实时进度列，并以轮询原位刷新，完成或失败时提示用户。

#### Scenario: 进度实时可见

- **WHEN** 批次正在生成中
- **THEN** 管理后台列表进度列展示当前百分比与阶段说明，且无需手动刷新即自动更新

#### Scenario: 生成失败可感知

- **WHEN** 生码过程抛出异常（如数据库错误）
- **THEN** 批次状态变为「生成失败」，progressText 记录错误摘要，前端弹出失败提示——批次不得永久停留在「生成中」
