-- 流转单表移除 hasException 字段
-- 执行时间: 2026-08-24
-- 说明: hasException 与 exceptionStatus 恒同步、语义重复，属冗余字段。
--      异常维度统一以 exceptionStatus(0-无异常 1-待处理 2-已解决) 表达。
--      dev 库由 synchronize 自动改表；本文件供生产库手动执行。
--      注意：idx_hasException 索引随列删除一并移除（MySQL 特性），
--      异常筛选查询走 exceptionStatus，若日后量大再按需补索引。

ALTER TABLE `inventory_transfer`
DROP COLUMN `hasException`;