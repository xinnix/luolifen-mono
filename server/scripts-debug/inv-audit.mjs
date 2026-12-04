// 只读排查：全库审计
// 1. 所有已完成撤销(type=0)的流转单 → 是否有对应"撤销出库"回冲记录
// 2. 各经销商/产品的 库存账面 vs 实际在库码数 一致性
import mysql from 'mysql2/promise';
import { fileURLToPath } from 'node:url';

try {
  // 数据库连接从环境变量来(server/.env 或外部注入);.env 不存在时用外部环境变量/默认值
  process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
} catch {}
const conn = await mysql.createConnection({
  host: process.env.MYSQL_HOST || '127.0.0.1', port: Number(process.env.MYSQL_PORT) || 3306,
  user: process.env.MYSQL_USERNAME || 'root', password: process.env.MYSQL_PASSWORD ?? '',
  database: process.env.MYSQL_DATABASE || 'lily-dev',
  multipleStatements: true,
});

async function q(title, sql, params = []) {
  console.log(`\n===== ${title} =====`);
  const [rows] = await conn.execute(sql, params);
  console.table(rows);
  return rows;
}

// 1. 已撤销的普通出库单 vs 回冲记录
await q(
  '已撤销出库单 及 其回冲记录存在性',
  `SELECT t.id, t.transferOrderNumber, t.fromDealerId, t.fromDealerName, t.status, t.revokeTime,
          (SELECT COUNT(*) FROM inventory_adjust a
            WHERE a.reason LIKE CONCAT('撤销出库流转单号:', t.transferOrderNumber)) AS revokeAdjustCount,
          (SELECT COUNT(*) FROM inventory_adjust a
            WHERE a.reason LIKE CONCAT('出库流转单号:', t.transferOrderNumber)) AS outAdjustCount
   FROM inventory_transfer t
   WHERE t.status = 3 AND t.revokeTime IS NOT NULL AND t.type = 0
   ORDER BY t.id`
);

// 2. 账实核对：库存表 vs 在库码数
//    在库码口径: currentDealerId=该经销商, transferStatus=0, isDestroyed=0, isSold=0, exceptionPending=0
//    箱码(type=box)不计产品库存; 只统计 type='product'
await q(
  '账实核对（仅显示不一致的 dealer/product）',
  `SELECT s.dealerId, s.dealerName, s.productId, s.productName,
          s.currentStockQuantity AS ledgerStock,
          (SELECT COUNT(*) FROM item_code_code c
            WHERE c.currentDealerId = s.dealerId AND c.productId = s.productId
              AND c.type = 'product' AND c.transferStatus = 0
              AND c.isDestroyed = 0 AND c.isSold = 0 AND c.exceptionPending = 0) AS actualCodes,
          s.currentStockQuantity -
          (SELECT COUNT(*) FROM item_code_code c
            WHERE c.currentDealerId = s.dealerId AND c.productId = s.productId
              AND c.type = 'product' AND c.transferStatus = 0
              AND c.isDestroyed = 0 AND c.isSold = 0 AND c.exceptionPending = 0) AS diff
   FROM inventory_stock s
   HAVING diff != 0
   ORDER BY ABS(diff) DESC`
);

await conn.end();
