import { Provide, Logger, ILogger } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { InventorySoldRecordsEntity } from '../entity/soldRecords';
import { InventoryReturnRecordsEntity } from '../entity/returnRecords';
import { ProductProductEntity } from '../../product/entity/product';

/**
 * 销售记录服务
 */
@Provide()
export class InventorySoldRecordsService extends BaseService {
  @InjectEntityModel(InventorySoldRecordsEntity)
  soldRecordsEntity: Repository<InventorySoldRecordsEntity>;

  /** 退货记录（流水账明细读取，注入方式同 return.ts） */
  @InjectEntityModel(InventoryReturnRecordsEntity)
  returnRecordsEntity: Repository<InventoryReturnRecordsEntity>;

  @InjectEntityModel(ProductProductEntity)
  productEntity: Repository<ProductProductEntity>;

  @Logger()
  logger: ILogger;

  /**
   * 获取销售汇总统计（按经销商和产品汇总）
   * 流水账口径：退货不删除销售记录，故直接由 inventory_sold_records 计算
   * 总售出(salesCount) / 退货(returnCount) / 净销(netSalesCount) 及其金额。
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
        COUNT(*) AS salesCount,
        SUM(CASE WHEN a.returnStatus = 1 THEN 1 ELSE 0 END) AS returnCount,
        COUNT(*) - SUM(CASE WHEN a.returnStatus = 1 THEN 1 ELSE 0 END) AS netSalesCount,
        COALESCE(MAX(b.price), 0) AS unitPrice,
        COUNT(*) * COALESCE(MAX(b.price), 0) AS totalValue,
        SUM(CASE WHEN a.returnStatus = 1 THEN 1 ELSE 0 END) * COALESCE(MAX(b.price), 0) AS returnValue,
        (COUNT(*) - SUM(CASE WHEN a.returnStatus = 1 THEN 1 ELSE 0 END)) * COALESCE(MAX(b.price), 0) AS netTotalValue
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

  /**
   * 退货记录分页（管理端 soldRecords 页退货明细）
   * 日期按原售出时间 soldTime，status=0 正常退货。
   */
  async returnPage(params: any) {
    const {
      page = 1,
      size = 20,
      brandId,
      soldDealerId,
      productId,
      isQualityIssue,
      startTime,
      endTime,
      keyword,
    } = params;

    let where = 'r.status = 0';
    const queryParams: any[] = [];

    if (brandId) {
      where += ' AND r.brandId = ?';
      queryParams.push(brandId);
    }

    if (soldDealerId) {
      where += ' AND r.soldDealerId = ?';
      queryParams.push(soldDealerId);
    }

    if (productId) {
      where += ' AND r.productId = ?';
      queryParams.push(productId);
    }

    if (
      isQualityIssue !== undefined &&
      isQualityIssue !== null &&
      isQualityIssue !== ''
    ) {
      where += ' AND r.isQualityIssue = ?';
      queryParams.push(isQualityIssue);
    }

    if (startTime && endTime) {
      where += ' AND r.soldTime >= ? AND r.soldTime <= ?';
      queryParams.push(startTime, endTime);
    }

    if (keyword) {
      where +=
        ' AND (r.codeValue LIKE ? OR r.productName LIKE ? OR r.buyerName LIKE ? OR r.soldDealerName LIKE ?)';
      const keywordPattern = `%${keyword}%`;
      queryParams.push(
        keywordPattern,
        keywordPattern,
        keywordPattern,
        keywordPattern
      );
    }

    const listQuery = `
      SELECT *
      FROM inventory_return_records r
      WHERE ${where}
      ORDER BY r.createTime DESC
      LIMIT ? OFFSET ?
    `;
    const listParams = [...queryParams, size, (page - 1) * size];
    const list = await this.returnRecordsEntity.query(listQuery, listParams);

    const countQuery = `
      SELECT COUNT(*) AS total
      FROM inventory_return_records r
      WHERE ${where}
    `;
    const countResult = await this.returnRecordsEntity.query(
      countQuery,
      queryParams
    );

    return {
      list,
      pagination: {
        page,
        size,
        total: parseInt(countResult[0]?.total || 0),
      },
    };
  }

  /**
   * 销售流水分页（管理端下钻：某门店+产品的逐条售出记录，含退货状态与购买人）
   */
  async soldPage(params: any) {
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

    let where = '1=1';
    const queryParams: any[] = [];

    if (brandId) {
      where += ' AND a.brandId = ?';
      queryParams.push(brandId);
    }

    if (soldDealerId) {
      where += ' AND a.soldDealerId = ?';
      queryParams.push(soldDealerId);
    }

    if (productId) {
      where += ' AND a.productId = ?';
      queryParams.push(productId);
    }

    if (startTime && endTime) {
      where += ' AND a.soldTime >= ? AND a.soldTime <= ?';
      queryParams.push(startTime, endTime);
    }

    if (keyword) {
      where +=
        ' AND (a.codeValue LIKE ? OR a.productName LIKE ? OR a.soldDealerName LIKE ?)';
      const keywordPattern = `%${keyword}%`;
      queryParams.push(keywordPattern, keywordPattern, keywordPattern);
    }

    const listQuery = `
      SELECT
        a.id,
        a.codeValue,
        a.productName,
        a.catNumber,
        a.brandName,
        a.soldDealerName,
        a.buyerId,
        COALESCE(u.nickName, u.realName, '') AS buyerName,
        a.soldTime,
        a.returnStatus,
        a.returnedAt
      FROM inventory_sold_records a
      LEFT JOIN user_info u ON u.id = a.buyerId
      WHERE ${where}
      ORDER BY a.soldTime DESC
      LIMIT ? OFFSET ?
    `;
    const listParams = [...queryParams, size, (page - 1) * size];
    const list = await this.soldRecordsEntity.query(listQuery, listParams);

    const countQuery = `
      SELECT COUNT(*) AS total
      FROM inventory_sold_records a
      WHERE ${where}
    `;
    const countResult = await this.soldRecordsEntity.query(
      countQuery,
      queryParams
    );

    return {
      list,
      pagination: {
        page,
        size,
        total: parseInt(countResult[0]?.total || 0),
      },
    };
  }
}