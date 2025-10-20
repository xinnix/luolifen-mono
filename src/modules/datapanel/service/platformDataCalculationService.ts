import { Inject, Provide, Logger } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, Between } from 'typeorm';
import { ILogger } from '@midwayjs/logger';
import { DatapanelPlatformMonthlyReportEntity } from '../entity/platformMonthlyReport';
import { ItemCodeCodeEntity } from '../../itemcode/entity/code';
import { ProductProductEntity } from '../../product/entity/product';

/**
 * 平台数据计算服务
 * 负责生成平台月报统计
 */
@Provide()
export class PlatformDataCalculationService extends BaseService {
  @InjectEntityModel(DatapanelPlatformMonthlyReportEntity)
  platformMonthlyReportEntity: Repository<DatapanelPlatformMonthlyReportEntity>;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeEntity: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductEntity: Repository<ProductProductEntity>;

  @Logger()
  logger: ILogger;

  /**
   * 生成月报
   * @param reportDate 报告日期 (YYYY-MM-DD)
   */
  async generateMonthlyReport(reportDate: string) {
    this.logger.info(`开始生成平台月报: ${reportDate}`);

    try {
      // 检查是否已存在该月报告
      const existingReport = await this.platformMonthlyReportEntity.findOne({
        where: { reportDate },
      });

      if (existingReport) {
        this.logger.info(`月报已存在，跳过生成: ${reportDate}`);
        return existingReport;
      }

      // 计算月报统计数据
      const stats = await this.calculateMonthlyStats(reportDate);

      // 保存月报
      const monthlyReport = await this.platformMonthlyReportEntity.save({
        reportDate,
        genCodesCount: stats.genCodesCount,
        bindProductsCount: stats.bindProductsCount,
        bindProductsValue: stats.bindProductsValue,
        salesCount: stats.salesCount,
        salesValue: stats.salesValue,
        generatedAt: new Date(),
      });

      this.logger.info(`平台月报生成完成: ${reportDate}`, stats);
      return monthlyReport;
    } catch (error) {
      this.logger.error(`平台月报生成失败: ${reportDate}`, error);
      throw error;
    }
  }

  /**
   * 计算月报统计数据
   * @param reportDate 报告日期
   */
  private async calculateMonthlyStats(reportDate: string) {
    const year = parseInt(reportDate.split('-')[0]);
    const month = parseInt(reportDate.split('-')[1]);

    // 计算月份的开始和结束日期
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0, 23, 59, 59);

    // 1. 统计生成码数量
    const genCodesCount = await this.itemCodeCodeEntity.count({
      where: {
        createTime: Between(startDate, endDate),
      },
    });

    // 2. 统计绑定产品数量和价值
    const bindProductsData = await this.itemCodeCodeEntity
      .createQueryBuilder('code')
      .leftJoin(ProductProductEntity, 'product', 'product.id = code.productId')
      .select('COUNT(code.id)', 'count')
      .addSelect('SUM(product.price)', 'totalValue')
      .where('code.status = :status', { status: 1 })
      .andWhere('code.bindTime BETWEEN :startDate AND :endDate', {
        startDate,
        endDate,
      })
      .getRawOne();

    const bindProductsCount = parseInt(bindProductsData.count) || 0;
    const bindProductsValue = parseFloat(bindProductsData.totalValue) || 0;

    // 3. 统计销售数量和价值
    const salesData = await this.itemCodeCodeEntity
      .createQueryBuilder('code')
      .leftJoin(ProductProductEntity, 'product', 'product.id = code.productId')
      .select('COUNT(code.id)', 'count')
      .addSelect('SUM(product.price)', 'totalValue')
      .where('code.isSold = :isSold', { isSold: true })
      .andWhere('code.soldTime BETWEEN :startDate AND :endDate', {
        startDate,
        endDate,
      })
      .getRawOne();

    const salesCount = parseInt(salesData.count) || 0;
    const salesValue = parseFloat(salesData.totalValue) || 0;

    return {
      genCodesCount,
      bindProductsCount,
      bindProductsValue,
      salesCount,
      salesValue,
    };
  }

  /**
   * 获取月报
   * @param reportDate 报告日期
   */
  async getMonthlyReport(reportDate: string) {
    return await this.platformMonthlyReportEntity.findOne({
      where: { reportDate },
    });
  }

  /**
   * 获取月报列表
   * @param startDate 开始日期
   * @param endDate 结束日期
   */
  async getMonthlyReportList(startDate: string, endDate: string) {
    return await this.platformMonthlyReportEntity.find({
      where: {
        reportDate: Between(startDate, endDate),
      },
      order: {
        reportDate: 'DESC',
      },
    });
  }

  /**
   * 重新生成月报（覆盖已存在的数据）
   * @param reportDate 报告日期
   */
  async regenerateMonthlyReport(reportDate: string) {
    this.logger.info(`重新生成平台月报: ${reportDate}`);

    // 删除已存在的报告
    await this.platformMonthlyReportEntity.delete({ reportDate });

    // 重新生成
    return await this.generateMonthlyReport(reportDate);
  }
}
