## 1. 数据层

- [x] 1.1 新增 `entity/sequence.ts`（item_code_brand_sequence，brandId 唯一 + nextSequence bigint）
- [x] 1.2 `entity/batch.ts` 加 sequenceStart（bigint nullable）/ progress（smallint）/ progressText（varchar 100）

## 2. 后端服务

- [x] 2.1 `service/batch.ts`：MAX_GENERATE_QUANTITY=1000000；add() 先分配区间后落库（product 类型）
- [x] 2.2 新增 `allocateSequenceRange(brandId, qty)`：懒初始化（真 MAX + INSERT IGNORE）+ 独占 queryRunner 原子分配（LAST_INSERT_ID 会话快照）
- [x] 2.3 generateExcel 拆为 createExcelWriter（流式 WorkbookWriter）+ zipAndUploadExcel

## 3. 生码事件重写

- [x] 3.1 `event/batch.ts`：整体 try/catch（失败置 status=2 + progressText）
- [x] 3.2 分块循环：生成 → 参数化多值 INSERT → 流式写 Excel 行 → 更新 progress
- [x] 3.3 删除 getMaxSequenceNumber / In() 查重 / batchInsertCodes 三兄弟（伪事务）
- [x] 3.4 sequenceStart 为空的旧数据兜底（补分配）

## 4. 前端

- [x] 4.1 `batch.vue` 上限文案/校验 100 万（step 1000），确认框补耗时提示
- [x] 4.2 删除死代码进度条 refs 与表单项
- [x] 4.3 列表加「进度」列（#column-progress 插槽）
- [x] 4.4 轮询：getParams + page + Table.setData，myBatchIds 提示，自停/防重入/onUnmounted 清理

## 5. 迁移与文档

- [x] 5.1 `server/sql/batch_code_generation_20260920.sql`（建表 + 幂等加列 + 存量水位初始化 + 可选遗留批次置失败）
- [x] 5.2 数据字典.md 批次表新字段 + 新表说明

## 6. 验证（2026-09-20 本地 e2e 已全部通过）

- [x] 6.1 并发 e2e：5 轮（品牌 1/3/5，含懒初始化竞态与"生成中继续并发"），区间零重叠、全表零重复码、水位精确
- [x] 6.2 100 万压测：32 秒完成，RSS 峰值 238MB 回落 50MB，区间精确 [1..1000000]
- [x] 6.3 失败路径：撞唯一索引批次正确落 status=2 + 错误摘要，前端红色展示
- [x] 6.4 openspec validate --strict 通过
- 验证中修复：CONV() 返回字符串导致 MAX 字典序比较水位算小（CAST AS UNSIGNED 修复）
- 测试数据已清理（143.5 万码 + 16 批次 + 水位现场恢复）

## 7. 追加修复（2026-09-20 下午，下载链路）

- [x] 7.1 本地 upload hook `uploadWithKey` URL 拼接修复：domain+key 补斜杠 + 剥掉 public/ 前缀（静态根为 <baseDir>/../public，prefix '/'）——此前产出 `8001public/...` 畸形 URL 导致前端下载 about:blank#blocked
- [x] 7.2 `zipAndUploadExcel` 重构：zip 输出到 os.tmpdir() 与最终落盘分离（此前 key 传临时文件自身，unlinkSync 误删唯一副本）；key 规范为 `public/uploads/codebatch/<file>`；URL 协议规范化（本地保留 http、外网 http→https）
- [x] 7.3 下载文件名改为 `品牌_批次_生成日期时间.zip`（品牌中文名 + 批次ID + YYYYMMDDHHmmss）
- [x] 7.4 验证：生成 2000 码批次 → URL `http://127.0.0.1:8001/uploads/codebatch/黛昂丝_26_....zip` → HTTP 200 → 浏览器点击下载落地 ~/Downloads，zip 密码解压 2001 行正确
- 说明：老批次（OSS URL）不受影响；本地环境 upload-oss 插件被禁用（status=0）回退内置 local hook 才暴露此问题
