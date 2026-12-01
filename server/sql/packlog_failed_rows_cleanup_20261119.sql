-- pack_log 封箱失败残留行被流转 UPDATE 误改的数据修复
--
-- 根因（生产数据已证实）：外部仓库系统对同一箱码可能推送多次封箱（早期货号未建档
-- 时留下 status=3 失败行，建档后重推成功留下 status=1 行）。inventory/transfer.ts
-- 中 6 处按 boxCode 更新 pack_log 的 UPDATE 此前不带状态过滤，导致流转/拆包时
-- 把同码的失败残留行一并误改（packStatus 0→2、写入 unpackTime 等）。
-- 代码已在 transfer.ts 全部 6 处补上 status: 1 过滤（根治），本脚本清理存量脏数据。
--
-- 影响面（2026-11-19 生产排查）：
--   拆包误改的失败行共 16 条，涉及 18 个箱码，例如：
--   X260825AB0003 / X260827EB0010 / X260904AC0113 / X260904AC0121 /
--   X260908AA0006 / X260908AA0010 / X260908AA0011 / X260908AA0022 /
--   X260909MB0004~0007 / X261110MC0040~0043 等
--
-- 注意：失败行（status=3）无任何业务读方参与库存/流转语义，本修复仅还原其
-- packStatus/unpackTime 形态（与未被误改的失败行一致，如 X260909AB0023 组）。
-- 执行前可先跑下方【校验查询】确认影响行数。

-- 【校验查询】被拆包误改的失败行
SELECT id, boxCode, packStatus,status, unpackTime, unpackOperatorName, createTime
FROM item_code_pack_log
WHERE status = 3 AND packStatus = 2;

-- 【校验查询】排查整箱流转是否也误改过失败行（transferStatus/currentDealerId）
-- 若有结果需人工核对该行 currentDealerId 是否被写成了流转目标经销商
SELECT id, boxCode, currentDealerId, currentDealerName, transferStatus, createTime
FROM item_code_pack_log
WHERE status = 3 AND transferStatus IS NOT NULL AND transferStatus <> 0;

-- 【修复】还原被拆包误改的失败行（packStatus 还原为 0，与未误改失败行形态一致）
UPDATE item_code_pack_log
SET packStatus = 0,
    unpackTime = NULL,
    unpackOperatorId = NULL,
    unpackOperatorName = NULL
WHERE status = 3 AND packStatus = 2;
