import { Provide, Logger, ILogger } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { InventorySoldRecordsEntity } from '../entity/soldRecords';
import { ProductProductEntity } from '../../product/entity/product';

/**
 * 销售记录服务
 */
@Provide()
export class InventorySoldRecordsService extends BaseService {
  @InjectEntityModel(InventorySoldRecordsEntity)
  soldRecordsEntity: Repository<InventorySoldRecordsEntity>;

  @InjectEntityModel(ProductProductEntity)
  productEntity: Repository<ProductProductEntity>;

  @Logger()
  logger: ILogger;

  /**
   * 获取销售汇总统计（按经销商和产品汇总，排序并计算总价值）
   */
  async getSummary(params: any) {
    const {
      page = 1,
      size = 20,
      brandId,
      soldDealerId,
      productId,
      startTime,
      endTime,
      keyword,
    } = params;

    // 构建查询条件和参数数组
    let whereConditions = '1=1';
    const queryParams: any[] = [];

    if (brandId) {
      whereConditions += ' AND a.brandId = ?';
      queryParams.push(brandId);
    }

    if (soldDealerId) {
      whereConditions += ' AND a.soldDealerId = ?';
      queryParams.push(soldDealerId);
    }

    if (productId) {
      whereConditions += ' AND a.productId = ?';
      queryParams.push(productId);
    }

    if (startTime && endTime) {
      whereConditions += ' AND a.soldTime >= ? AND a.soldTime <= ?';
      queryParams.push(startTime, endTime);
    }

    if (keyword) {
      whereConditions +=
        ' AND (a.productName LIKE ? OR a.soldDealerName LIKE ? OR a.brandName LIKE ?)';
      const keywordPattern = `%${keyword}%`;
      queryParams.push(keywordPattern, keywordPattern, keywordPattern);
    }

    // 汇总查询SQL - 按经销商和产品分组统计
    const summaryQuery = `
      SELECT 
        a.soldDealerId,
        a.soldDealerName,
        a.productId,
        a.productName,
        a.catNumber,
        a.brandId,
        a.brandName,
        COUNT(*) as salesCount,
        MAX(b.price) as unitPrice,
        COUNT(*) * MAX(b.price) as totalValue
      FROM inventory_sold_records a
      LEFT JOIN product_product b ON a.productId = b.id
      WHERE ${whereConditions}
      GROUP BY a.soldDealerId, a.soldDealerName, a.productId, a.productName, a.catNumber, a.brandId, a.brandName
      ORDER BY salesCount DESC, totalValue DESC
      LIMIT ? OFFSET ?
    `;

    // 总数查询SQL
    const countQuery = `
      SELECT COUNT(*) as total
      FROM (
        SELECT 
          a.soldDealerId,
          a.productId
        FROM inventory_sold_records a
        WHERE ${whereConditions}
        GROUP BY a.soldDealerId, a.productId
      ) as temp
    `;

    // 执行汇总查询（添加limit和offset参数）
    const summaryParams = [...queryParams, size, (page - 1) * size];
    const summaryResult = await this.soldRecordsEntity.query(
      summaryQuery,
      summaryParams
    );

    // 执行总数查询（不需要limit和offset）
    const countResult = await this.soldRecordsEntity.query(
      countQuery,
      queryParams
    );

    const total = countResult[0]?.total || 0;

    return {
      list: summaryResult,
      pagination: {
        page,
        size,
        total: parseInt(total),
      },
    };
  }
}
