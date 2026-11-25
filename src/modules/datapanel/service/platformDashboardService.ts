import { Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCache } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, Between, In } from 'typeorm';
import { Context } from '@midwayjs/koa';
import { format, subDays, startOfMonth, endOfMonth, subMonths } from 'date-fns';
import { DatapanelPlatformMonthlyReportEntity } from '../entity/platformMonthlyReport';
import { ItemCodeCodeEntity } from '../../itemcode/entity/code';
import { ProductProductEntity } from '../../product/entity/product';
import { BrandBrandEntity } from '../../brand/entity/brand';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { InventoryStockEntity } from '../../inventory/entity/stock';
import { WarningWarningEntity } from '../../warning/entity/warning';
import { BaseSysUserEntity } from '../../base/entity/sys/user';

/**
 * 平台面板数据服务
 * 查询结果统一走 @CoolCache 缓存（码表百万级，实时聚合代价高），
 * 面板为统计展示场景，5 分钟缓存可接受
 */
@Provide()
export class PlatformDashboardService extends BaseService {
  @InjectEntityModel(DatapanelPlatformMonthlyReportEntity)
  platformMonthlyReportRepository: Repository<DatapanelPlatformMonthlyReportEntity>;

  @InjectEntityModel(ItemCodeCodeEntity)
  itemCodeCodeRepository: Repository<ItemCodeCodeEntity>;

  @InjectEntityModel(ProductProductEntity)
  productProductRepository: Repository<ProductProductEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntityRepository: Repository<DealerDealerEntity>;

  @InjectEntityModel(InventoryStockEntity)
  inventoryStockRepository: Repository<InventoryStockEntity>;

  @InjectEntityModel(WarningWarningEntity)
  warningWarningRepository: Repository<WarningWarningEntity>;

  @InjectEntityModel(BrandBrandEntity)
  brandBrandRepository: Repository<BrandBrandEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @Inject()
  ctx: Context;

  /**
   * 获取生产统计数据（支持品牌筛选）
   * 原 8 次全表聚合合并为 3 次：1 次条件聚合出累计/本月/上月 6 个指标 + 品牌分布 + 产品 Top10
   */
  @CoolCache(300000) // 缓存5分钟
  async getProductionStats(brandId?: number) {
    const now = new Date();
    const currentMonthStart = startOfMonth(now);
    const currentMonthEnd = endOfMonth(now);
    const lastMonthStart = startOfMonth(subMonths(now, 1));
    const lastMonthEnd = endOfMonth(subMonths(now, 1));

    // 一次条件聚合出：累计数量/产值、本月数量/产值、上月数量/产值
    // 先按产品聚合出各时段数量，外层再关联产品表乘单价，避免百万行级 join
    // 产值口径与原逻辑一致：每码记一次产品单价（不含 productQuantity）
    const summaryRows = await this.nativeQuery(
      `SELECT
        COALESCE(SUM(c.cnt), 0) AS totalCnt,
        COALESCE(SUM(c.cnt * p.price), 0) AS totalValue,
        COALESCE(SUM(c.curCnt), 0) AS curCnt,
        COALESCE(SUM(c.curCnt * p.price), 0) AS curValue,
        COALESCE(SUM(c.lastCnt), 0) AS lastCnt,
        COALESCE(SUM(c.lastCnt * p.price), 0) AS lastValue
      FROM (
        SELECT productId,
          COUNT(*) AS cnt,
          SUM(CASE WHEN bindTime >= ? AND bindTime <= ? THEN 1 ELSE 0 END) AS curCnt,
          SUM(CASE WHEN bindTime >= ? AND bindTime <= ? THEN 1 ELSE 0 END) AS lastCnt
        FROM item_code_code
        WHERE status = 1 AND (? IS NULL OR brandId = ?)
        GROUP BY productId
      ) c
      LEFT JOIN product_product p ON p.id = c.productId`,
      [
        currentMonthStart,
        currentMonthEnd,
        lastMonthStart,
        lastMonthEnd,
        brandId ?? null,
        brandId ?? null,
      ]
    );

    const summary = summaryRows[0] || {};
    const totalProductsCount = parseInt(summary.totalCnt) || 0;
    const totalProductsValue = parseFloat(summary.totalValue) || 0;
    const curMonthProductionCount = parseInt(summary.curCnt) || 0;
    const curMonthProductionValue = parseFloat(summary.curValue) || 0;
    const lastMonthProductionCount = parseInt(summary.lastCnt) || 0;
    const lastMonthProductionValue = parseFloat(summary.lastValue) || 0;

    // 平均单价
    const avgProductValue =
      totalProductsCount > 0 ? totalProductsValue / totalProductsCount : 0;

    // 计算月度增长率
    const monthlyProductsCountGrowth =
      lastMonthProductionCount > 0
        ? ((curMonthProductionCount - lastMonthProductionCount) /
            lastMonthProductionCount) *
          100
        : 0;

    const monthlyProductsValueGrowth =
      lastMonthProductionValue > 0
        ? ((curMonthProductionValue - lastMonthProductionValue) /
            lastMonthProductionValue) *
          100
        : 0;

    // 品牌分布 / 产品分布（饼图）
    let brandDistribution;
    if (brandId) {
      // 选中品牌时，显示该品牌下的产品分布
      const productStats = await this.itemCodeCodeRepository
        .createQueryBuilder('code')
        .leftJoin(
          ProductProductEntity,
          'product',
          'product.id = code.productId'
        )
        .select('product.name', 'productName')
        .addSelect('COUNT(code.id)', 'count')
        .addSelect('SUM(product.price)', 'value')
        .where('code.status = :status', { status: 1 })
        .andWhere('code.brandId = :brandId', { brandId })
        .groupBy('product.id, product.name')
        .orderBy('COUNT(code.id)', 'DESC')
        .getRawMany();

      brandDistribution = productStats.map(item => ({
        name: item.productName || '未知产品',
        count: parseInt(item.count),
        value: parseFloat(item.value) || 0,
        percent:
          totalProductsCount > 0
            ? Math.round((parseInt(item.count) / totalProductsCount) * 100)
            : 0,
      }));
    } else {
      // 全部品牌时，显示品牌比例
      const brandStats = await this.itemCodeCodeRepository
        .createQueryBuilder('code')
        .leftJoin(BrandBrandEntity, 'brand', 'brand.id = code.brandId')
        .leftJoin(
          ProductProductEntity,
          'product',
          'product.id = code.productId'
        )
        .select('brand.name', 'brandName')
        .addSelect('COUNT(code.id)', 'count')
        .addSelect('SUM(product.price)', 'value')
        .where('code.status = :status', { status: 1 })
        .groupBy('code.brandId')
        .orderBy('COUNT(code.id)', 'DESC')
        .getRawMany();

      brandDistribution = brandStats.map(item => ({
        name: item.brandName || '未知品牌',
        count: parseInt(item.count),
        value: parseFloat(item.value) || 0,
        percent:
          totalProductsCount > 0
            ? Math.round((parseInt(item.count) / totalProductsCount) * 100)
            : 0,
      }));
    }

    // 生产数量排名前十的产品
    const topQuery = this.itemCodeCodeRepository
      .createQueryBuilder('code')
      .leftJoin(ProductProductEntity, 'product', 'product.id = code.productId')
      .select('product.name', 'productName')
      .addSelect('product.brandName', 'brandName')
      .addSelect('COUNT(code.id)', 'count')
      .addSelect('SUM(product.price)', 'totalValue')
      .addSelect('product.price', 'unitPrice')
      .where('code.status = :status', { status: 1 });

    if (brandId) {
      topQuery.andWhere('code.brandId = :brandId', { brandId });
    }

    const topProducedProducts = await topQuery
      .groupBy('product.id, product.name, product.brandName, product.price')
      .orderBy('COUNT(code.id)', 'DESC')
      .limit(10)
      .getRawMany();

    const productRanking = topProducedProducts.map(item => ({
      name: item.productName || '未知产品',
      category: item.brandName || '未知品牌',
      count: parseInt(item.count),
      value: parseFloat(item.totalValue) || 0,
      unitPrice: parseFloat(item.unitPrice) || 0,
    }));

    return {
      totalProductsCount,
      totalProductsValue,
      avgProductValue: Math.round(avgProductValue),
      curMonthProductionCount,
      curMonthProductionValue,
      monthlyProductsCountGrowth:
        Math.round(monthlyProductsCountGrowth * 10) / 10,
      monthlyProductsValueGrowth:
        Math.round(monthlyProductsValueGrowth * 10) / 10,
      brandDistribution,
      productRanking,
    };
  }

  /**
   * 获取生产趋势（支持品牌和时间筛选）
   */
  @CoolCache(300000) // 缓存5分钟
  async getProductionTrand(
    brandId?: number,
    startDate?: string,
    endDate?: string
  ) {
    const now = new Date();

    if (brandId) {
      // 品牌筛选时，从 itemcode 表实时按月统计
      const rangeStart = startDate ? new Date(startDate) : subMonths(now, 12);
      const rangeEnd = endDate ? new Date(endDate) : now;

      const monthlyData = await this.itemCodeCodeRepository
        .createQueryBuilder('code')
        .leftJoin(
          ProductProductEntity,
          'product',
          'product.id = code.productId'
        )
        .select("DATE_FORMAT(code.bindTime, '%Y-%m')", 'month')
        .addSelect('COUNT(code.id)', 'bindProductsCount')
        .addSelect('SUM(product.price)', 'bindProductsValue')
        .addSelect(
          'SUM(CASE WHEN code.isSold = 1 THEN code.productQuantity * product.price ELSE 0 END)',
          'salesValue'
        )
        .addSelect(
          'SUM(CASE WHEN code.isSold = 1 THEN 1 ELSE 0 END)',
          'salesCount'
        )
        .where('code.status = :status', { status: 1 })
        .andWhere('code.bindTime >= :start', { start: rangeStart })
        .andWhere('code.bindTime <= :end', { end: rangeEnd })
        .andWhere('code.brandId = :brandId', { brandId })
        .groupBy("DATE_FORMAT(code.bindTime, '%Y-%m')")
        .orderBy('month', 'ASC')
        .getRawMany();

      return monthlyData.map(item => ({
        month: item.month,
        genCodesCount: 0,
        bindProductsCount: parseInt(item.bindProductsCount) || 0,
        bindProductsValue: parseFloat(item.bindProductsValue) || 0,
        salesCount: parseInt(item.salesCount) || 0,
        salesValue: parseFloat(item.salesValue) || 0,
      }));
    }

    // 全部品牌：使用月报表（预聚合数据）
    const twelveMonthsAgo = subMonths(now, 12);
    const rangeStart = startDate ? new Date(startDate) : twelveMonthsAgo;
    const rangeEnd = endDate ? new Date(endDate) : now;

    const monthlyReports = await this.platformMonthlyReportRepository.find({
      where: {
        reportDate: Between(
          format(rangeStart, 'yyyy-MM-dd'),
          format(rangeEnd, 'yyyy-MM-dd')
        ),
      },
      order: { reportDate: 'ASC' },
    });

    return monthlyReports.map(report => ({
      month: report.reportDate.substring(0, 7),
      genCodesCount: report.genCodesCount,
      bindProductsCount: report.bindProductsCount,
      bindProductsValue: report.bindProductsValue,
      salesCount: report.salesCount,
      salesValue: report.salesValue,
    }));
  }

  /**
   * 获取经销商统计（支持品牌筛选）
   */
  @CoolCache(300000) // 缓存5分钟
  async getDealerStats(brandId?: number) {
    // 构建基础查询，FIND_IN_SET 过滤经销商代理品牌
    const baseQuery =
      this.dealerDealerEntityRepository.createQueryBuilder('dealer');
    if (brandId) {
      baseQuery.andWhere('FIND_IN_SET(:brandId, dealer.brandIds) > 0', {
        brandId,
      });
    }

    const totalDealerCount = await baseQuery.getCount();
    const areaDealerCount = await baseQuery
      .clone()
      .andWhere('dealer.level = :level', { level: 1 })
      .getCount();
    const shopDealerCount = await baseQuery
      .clone()
      .andWhere('dealer.level = :level', { level: 2 })
      .getCount();

    return {
      totalDealerCount: totalDealerCount - 1,
      areaDealerCount,
      shopDealerCount,
      activeDealerCount: totalDealerCount - 1,
    };
  }

  /**
   * 获取经销商累计进货排行（支持品牌筛选）
   */
  @CoolCache(300000) // 缓存5分钟
  async getDealerAccStoreRank(brandId?: number) {
    const query = this.inventoryStockRepository
      .createQueryBuilder('stock')
      .leftJoin(ProductProductEntity, 'product', 'product.id = stock.productId')
      .leftJoin(DealerDealerEntity, 'dealer', 'dealer.id = stock.dealerId')
      .select('stock.dealerId', 'dealerId')
      .addSelect('stock.dealerName', 'dealerName')
      .addSelect('SUM(stock.totalProductionQuantity)', 'totalQuantity')
      .addSelect(
        'SUM(stock.totalProductionQuantity * product.price)',
        'totalValue'
      )
      .where('dealer.level = :level', { level: 1 });

    if (brandId) {
      query.andWhere('product.brandId = :brandId', { brandId });
    }

    const dealerRankingData = await query
      .groupBy('stock.dealerId, stock.dealerName')
      .orderBy('SUM(stock.totalProductionQuantity)', 'DESC')
      .getRawMany();

    const dealerRanking = dealerRankingData.map(item => ({
      dealerId: item.dealerId,
      dealerName: item.dealerName || '未知经销商',
      totalQuantity: parseInt(item.totalQuantity) || 0,
      totalValue: parseFloat(item.totalValue) || 0,
      productCount: parseInt(item.productCount) || 0,
      avgValue:
        parseInt(item.totalQuantity) > 0
          ? Math.round(
              parseFloat(item.totalValue) / parseInt(item.totalQuantity)
            )
          : 0,
    }));

    return {
      dealerRanking,
      totalDealers: dealerRanking.length,
    };
  }

  /**
   * 获取门店售卖排行（支持品牌筛选）
   * 前端只消费门店级汇总，直接按门店分组，避免按「门店×产品」大分组后在内存二次聚合
   */
  @CoolCache(300000) // 缓存5分钟
  async getStoreSaleRank(brandId?: number) {
    const query = this.itemCodeCodeRepository
      .createQueryBuilder('code')
      .leftJoin(ProductProductEntity, 'product', 'product.id = code.productId')
      .select('code.currentDealerId', 'dealerId')
      .addSelect('code.currentDealerName', 'dealerName')
      .addSelect('COUNT(code.id)', 'soldCount')
      .addSelect('SUM(code.productQuantity)', 'totalQuantity')
      .addSelect('SUM(code.productQuantity * product.price)', 'totalValue')
      .where('code.isSold = :isSold', { isSold: 1 })
      .andWhere('code.currentDealerId IS NOT NULL');

    if (brandId) {
      query.andWhere('code.brandId = :brandId', { brandId });
    }

    const storeRankingData = await query
      .groupBy('code.currentDealerId, code.currentDealerName')
      // 按售卖数量降序，与前端条形图口径一致（图上画的是数量而非产值）
      .orderBy('SUM(code.productQuantity)', 'DESC')
      .getRawMany();

    const storeRanking = storeRankingData.map(item => {
      const totalQuantity = parseInt(item.totalQuantity) || 0;
      const totalValue = parseFloat(item.totalValue) || 0;
      return {
        dealerId: item.dealerId,
        dealerName: item.dealerName || '未知经销商',
        totalQuantity,
        totalValue,
        avgValue:
          totalQuantity > 0 ? Math.round(totalValue / totalQuantity) : 0,
      };
    });

    return {
      storeRanking,
      totalStores: storeRanking.length,
    };
  }

  /**
   * 获取预警统计（支持品牌筛选）
   */
  @CoolCache(300000) // 缓存5分钟
  async getWarningStats(brandId?: number) {
    const now = new Date();
    const yesterday = format(subDays(now, 1), 'yyyy-MM-dd');

    // 品牌筛选：查找代理该品牌的经销商ID集合
    let dealerIds: number[] | undefined;
    if (brandId) {
      const dealers = await this.dealerDealerEntityRepository
        .createQueryBuilder('dealer')
        .where('FIND_IN_SET(:brandId, dealer.brandIds) > 0', { brandId })
        .select('dealer.id')
        .getRawMany();
      dealerIds = dealers.map(d => Number(d.dealer_id)).filter(n => n > 0);
    }

    // 构建品牌相关的 dealerId 过滤条件
    const dealerWhere = dealerIds ? { dealerId: In(dealerIds) } : {};

    const crossAreaWarnings = await this.warningWarningRepository.count({
      where: { warningType: 'CROSS_AREA', status: 0, ...dealerWhere },
    });

    const lowStockWarnings = await this.warningWarningRepository.count({
      where: { warningType: 'STOCK_LOW', status: 0, ...dealerWhere },
    });

    const slowMovingWarnings = await this.warningWarningRepository.count({
      where: { warningType: 'SLOW_MOVING', status: 0, ...dealerWhere },
    });

    const yesterdayCrossArea = await this.warningWarningRepository.count({
      where: {
        warningType: 'CROSS_AREA',
        ...dealerWhere,
        triggerTime: Between(
          new Date(yesterday + ' 00:00:00'),
          new Date(yesterday + ' 23:59:59')
        ),
      },
    });

    const yesterdayLowStock = await this.warningWarningRepository.count({
      where: {
        warningType: 'STOCK_LOW',
        ...dealerWhere,
        triggerTime: Between(
          new Date(yesterday + ' 00:00:00'),
          new Date(yesterday + ' 23:59:59')
        ),
      },
    });

    const yesterdaySlowMoving = await this.warningWarningRepository.count({
      where: {
        warningType: 'SLOW_MOVING',
        ...dealerWhere,
        triggerTime: Between(
          new Date(yesterday + ' 00:00:00'),
          new Date(yesterday + ' 23:59:59')
        ),
      },
    });

    const calculateChangeRate = (current: number, previous: number) => {
      if (previous === 0) return current > 0 ? 100 : 0;
      return Math.round(((current - previous) / previous) * 100 * 100) / 100;
    };

    // 预警列表（最近10条未处理的）
    const warningListWhere: any = { status: 0, ...dealerWhere };
    const warningList = await this.warningWarningRepository.find({
      where: warningListWhere,
      order: { triggerTime: 'DESC' },
      take: 10,
    });

    const formattedWarningList = warningList.map(warning => ({
      id: warning.id,
      dealerId: warning.dealerId,
      dealerName: warning.dealerName,
      warningType: warning.warningType,
      level: warning.level,
      detail: warning.detail,
      triggerTime: warning.triggerTime,
      status: warning.status,
      typeLabel:
        warning.warningType === 'STOCK_LOW'
          ? '低库存'
          : warning.warningType === 'CROSS_AREA'
          ? '窜货'
          : warning.warningType === 'SLOW_MOVING'
          ? '滞销'
          : warning.warningType === 'STOCK_HIGH'
          ? '高库存'
          : warning.warningType === 'RECEIPT_EXCEPTION'
          ? '收货异常'
          : '其他',
      levelLabel:
        warning.level === 1 ? '紧急' : warning.level === 2 ? '重要' : '一般',
    }));

    return {
      crossAreaWarnings,
      lowStockWarnings,
      slowMovingWarnings,
      crossAreaWarningChange: calculateChangeRate(
        crossAreaWarnings,
        yesterdayCrossArea
      ),
      lowStockWarningChange: calculateChangeRate(
        lowStockWarnings,
        yesterdayLowStock
      ),
      slowMovingWarningChange: calculateChangeRate(
        slowMovingWarnings,
        yesterdaySlowMoving
      ),
      warningList: formattedWarningList,
    };
  }

  /**
   * 获取品牌列表（按当前用户可管理的品牌过滤）
   * 依赖当前登录用户权限，不做全局缓存
   */
  async getBrandList() {
    // 获取当前用户的品牌权限
    const admin = this.ctx?.admin as any;
    let userBrandIds: number[] = [];
    if (admin && admin.username !== 'admin') {
      const user = await this.baseSysUserEntity.findOne({
        where: { id: admin.userId },
      });
      userBrandIds = (user?.brandIds || [])
        .map(id => Number(id))
        .filter(n => Number.isFinite(n) && n > 0);
    }

    let brands;
    if (userBrandIds.length > 0) {
      brands = await this.brandBrandRepository.find({
        where: { id: In(userBrandIds), status: 1, isDeleted: 0 },
        order: { name: 'ASC' },
      });
    } else {
      // 超管或无品牌限制 → 返回全部启用品牌
      brands = await this.brandBrandRepository.find({
        where: { status: 1, isDeleted: 0 },
        order: { name: 'ASC' },
      });
    }

    return brands.map(b => ({
      label: b.name,
      value: b.id,
    }));
  }
}
