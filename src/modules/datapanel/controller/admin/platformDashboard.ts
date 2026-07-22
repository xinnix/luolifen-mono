import { Provide, Controller, Get, Inject, Query, Post, Body } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { Repository, Between, In } from 'typeorm';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Context } from '@midwayjs/koa';
import { DatapanelPlatformMonthlyReportEntity } from '../../entity/platformMonthlyReport';
import { DatapanelBrandFlowDataEntity } from '../../entity/brandFlowData';
import { DatapanelProductFlowRankingEntity } from '../../entity/productFlowRanking';
import { DatapanelDealerDistributionEntity } from '../../entity/dealerDistribution';
import { ItemCodeCodeEntity } from '../../../itemcode/entity/code';
import { ProductProductEntity } from '../../../product/entity/product';
import { format, subDays, startOfMonth, endOfMonth, subMonths } from 'date-fns';
import { BrandBrandEntity } from '../../../brand/entity/brand';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';
import { InventoryStockEntity } from '../../../inventory/entity/stock';
import { WarningWarningEntity } from '../../../warning/entity/warning';
import { BaseSysUserEntity } from '../../../base/entity/sys/user';
import { PlatformDataCalculationService } from '../../service/platformDataCalculationService';

@Provide()
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: DatapanelPlatformMonthlyReportEntity,
})
export class AdminDatapanelPlatformDashboardController extends BaseController {
  @InjectEntityModel(DatapanelPlatformMonthlyReportEntity)
  platformMonthlyReportRepository: Repository<DatapanelPlatformMonthlyReportEntity>;
  @InjectEntityModel(DatapanelBrandFlowDataEntity)
  brandFlowDataRepository: Repository<DatapanelBrandFlowDataEntity>;
  @InjectEntityModel(DatapanelProductFlowRankingEntity)
  productFlowRankingRepository: Repository<DatapanelProductFlowRankingEntity>;
  @InjectEntityModel(DatapanelDealerDistributionEntity)
  dealerDistributionRepository: Repository<DatapanelDealerDistributionEntity>;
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

  @Inject()
  platformDataCalculationService: PlatformDataCalculationService;

  /**
   * 获取生产统计数据（支持品牌筛选）
   */
  @Get('/productionStats')
  async getProductionStats(
    @Query('brandId') brandId?: number,
  ) {
    const now = new Date();
    const currentMonthStart = startOfMonth(now);
    const currentMonthEnd = endOfMonth(now);
    const lastMonthStart = startOfMonth(subMonths(now, 1));
    const lastMonthEnd = endOfMonth(subMonths(now, 1));

    // 累计生产数量
    const countWhere: any = { status: 1 };
    if (brandId) countWhere.brandId = brandId;
    const totalProductsCount = await this.itemCodeCodeRepository.count({
      where: countWhere,
    });

    // 生产总值
    const productionValueQuery = await this.itemCodeCodeRepository
      .createQueryBuilder('code')
      .leftJoin(ProductProductEntity, 'product', 'product.id = code.productId')
      .select('SUM(product.price)', 'totalValue')
      .where('code.status = :status', { status: 1 })
      .andWhere(brandId ? 'code.brandId = :brandId' : '1=1', { brandId })
      .getRawOne();

    const totalProductsValue = productionValueQuery?.totalValue || 0;

    // 平均单价
    const avgProductValue =
      totalProductsCount > 0 ? totalProductsValue / totalProductsCount : 0;

    // 本月生产数量
    const monthWhere: any = {
      status: 1,
      bindTime: Between(currentMonthStart, currentMonthEnd),
    };
    if (brandId) monthWhere.brandId = brandId;
    const curMonthProductionCount = await this.itemCodeCodeRepository.count({
      where: monthWhere,
    });

    // 本月生产总值
    const curMonthValueQuery = await this.itemCodeCodeRepository
      .createQueryBuilder('code')
      .leftJoin(ProductProductEntity, 'product', 'product.id = code.productId')
      .select('SUM(product.price)', 'totalValue')
      .where('code.status = :status', { status: 1 })
      .andWhere('code.bindTime >= :start', { start: currentMonthStart })
      .andWhere('code.bindTime <= :end', { end: currentMonthEnd })
      .andWhere(brandId ? 'code.brandId = :brandId' : '1=1', { brandId })
      .getRawOne();

    const curMonthProductionValue = curMonthValueQuery?.totalValue || 0;

    // 上月生产数量
    const lastMonthWhere: any = {
      status: 1,
      bindTime: Between(lastMonthStart, lastMonthEnd),
    };
    if (brandId) lastMonthWhere.brandId = brandId;
    const lastMonthProductionCount = await this.itemCodeCodeRepository.count({
      where: lastMonthWhere,
    });

    // 上月生产总值
    const lastMonthValueQuery = await this.itemCodeCodeRepository
      .createQueryBuilder('code')
      .leftJoin(ProductProductEntity, 'product', 'product.id = code.productId')
      .select('SUM(product.price)', 'totalValue')
      .where('code.status = :status', { status: 1 })
      .andWhere('code.bindTime >= :start', { start: lastMonthStart })
      .andWhere('code.bindTime <= :end', { end: lastMonthEnd })
      .andWhere(brandId ? 'code.brandId = :brandId' : '1=1', { brandId })
      .getRawOne();

    const lastMonthProductionValue = lastMonthValueQuery?.totalValue || 0;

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
        .leftJoin(ProductProductEntity, 'product', 'product.id = code.productId')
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
        .leftJoin(ProductProductEntity, 'product', 'product.id = code.productId')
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

    return this.ok({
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
    });
  }

  /**
   * 获取生产趋势（支持品牌和时间筛选）
   */
  @Get('/productionTrand')
  async getProductionTrand(
    @Query('brandId') brandId?: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const now = new Date();

    if (brandId) {
      // 品牌筛选时，从 itemcode 表实时按月统计
      const rangeStart = startDate
        ? new Date(startDate)
        : subMonths(now, 12);
      const rangeEnd = endDate ? new Date(endDate) : now;

      const monthlyData = await this.itemCodeCodeRepository
        .createQueryBuilder('code')
        .leftJoin(ProductProductEntity, 'product', 'product.id = code.productId')
        .select(`DATE_FORMAT(code.bindTime, '%Y-%m')`, 'month')
        .addSelect('COUNT(code.id)', 'bindProductsCount')
        .addSelect('SUM(product.price)', 'bindProductsValue')
        .addSelect(
          `SUM(CASE WHEN code.isSold = 1 THEN code.productQuantity * product.price ELSE 0 END)`,
          'salesValue',
        )
        .addSelect(
          `SUM(CASE WHEN code.isSold = 1 THEN 1 ELSE 0 END)`,
          'salesCount',
        )
        .where('code.status = :status', { status: 1 })
        .andWhere('code.bindTime >= :start', { start: rangeStart })
        .andWhere('code.bindTime <= :end', { end: rangeEnd })
        .andWhere('code.brandId = :brandId', { brandId })
        .groupBy(`DATE_FORMAT(code.bindTime, '%Y-%m')`)
        .orderBy('month', 'ASC')
        .getRawMany();

      return this.ok(monthlyData.map(item => ({
        month: item.month,
        genCodesCount: 0,
        bindProductsCount: parseInt(item.bindProductsCount) || 0,
        bindProductsValue: parseFloat(item.bindProductsValue) || 0,
        salesCount: parseInt(item.salesCount) || 0,
        salesValue: parseFloat(item.salesValue) || 0,
      })));
    }

    // 全部品牌：使用月报表（预聚合数据）
    const twelveMonthsAgo = subMonths(now, 12);
    const rangeStart = startDate ? new Date(startDate) : twelveMonthsAgo;
    const rangeEnd = endDate ? new Date(endDate) : now;

    const monthlyReports = await this.platformMonthlyReportRepository.find({
      where: {
        reportDate: Between(
          format(rangeStart, 'yyyy-MM-dd'),
          format(rangeEnd, 'yyyy-MM-dd'),
        ),
      },
      order: { reportDate: 'ASC' },
    });

    const formattedData = monthlyReports.map(report => ({
      month: report.reportDate.substring(0, 7),
      genCodesCount: report.genCodesCount,
      bindProductsCount: report.bindProductsCount,
      bindProductsValue: report.bindProductsValue,
      salesCount: report.salesCount,
      salesValue: report.salesValue,
    }));

    return this.ok(formattedData);
  }

  /**
   * 获取经销商统计（支持品牌筛选）
   */
  @Get('/dealerStats')
  async getDealerStats(@Query('brandId') brandId?: number) {
    // 构建基础查询，FIND_IN_SET 过滤经销商代理品牌
    const baseQuery = this.dealerDealerEntityRepository
      .createQueryBuilder('dealer');
    if (brandId) {
      baseQuery.andWhere('FIND_IN_SET(:brandId, dealer.brandIds) > 0', { brandId });
    }

    const totalDealerCount = await baseQuery.getCount();
    const areaDealerCount = await baseQuery.clone()
      .andWhere('dealer.level = :level', { level: 1 }).getCount();
    const shopDealerCount = await baseQuery.clone()
      .andWhere('dealer.level = :level', { level: 2 }).getCount();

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
  @Get('/dealerAccStoreRank')
  async getDealerAccStoreRank(
    @Query('brandId') brandId?: number,
  ) {
    const query = this.inventoryStockRepository
      .createQueryBuilder('stock')
      .leftJoin(ProductProductEntity, 'product', 'product.id = stock.productId')
      .leftJoin(DealerDealerEntity, 'dealer', 'dealer.id = stock.dealerId')
      .select('stock.dealerId', 'dealerId')
      .addSelect('stock.dealerName', 'dealerName')
      .addSelect('SUM(stock.totalProductionQuantity)', 'totalQuantity')
      .addSelect(
        'SUM(stock.totalProductionQuantity * product.price)',
        'totalValue',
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
              parseFloat(item.totalValue) / parseInt(item.totalQuantity),
            )
          : 0,
    }));

    return this.ok({
      dealerRanking,
      totalDealers: dealerRanking.length,
    });
  }

  /**
   * 获取门店售卖排行（支持品牌筛选）
   */
  @Get('/storeSaleRank')
  async getStoreSaleRank(
    @Query('brandId') brandId?: number,
  ) {
    const query = this.itemCodeCodeRepository
      .createQueryBuilder('code')
      .leftJoin(ProductProductEntity, 'product', 'product.id = code.productId')
      .select('code.currentDealerId', 'dealerId')
      .addSelect('code.currentDealerName', 'dealerName')
      .addSelect('code.productId', 'productId')
      .addSelect('product.name', 'productName')
      .addSelect('COUNT(code.id)', 'soldCount')
      .addSelect('SUM(code.productQuantity)', 'totalQuantity')
      .addSelect('SUM(code.productQuantity * product.price)', 'totalValue')
      .addSelect('product.price', 'unitPrice')
      .where('code.isSold = :isSold', { isSold: 1 })
      .andWhere('code.currentDealerId IS NOT NULL');

    if (brandId) {
      query.andWhere('code.brandId = :brandId', { brandId });
    }

    const storeRankingData = await query
      .groupBy(
        'code.currentDealerId, code.currentDealerName, code.productId, product.name, product.price',
      )
      .orderBy('SUM(code.productQuantity * product.price)', 'DESC')
      .getRawMany();

    const dealerSalesMap = new Map();

    storeRankingData.forEach(item => {
      const dealerId = item.dealerId;
      if (!dealerSalesMap.has(dealerId)) {
        dealerSalesMap.set(dealerId, {
          dealerId: dealerId,
          dealerName: item.dealerName || '未知经销商',
          totalQuantity: 0,
          totalValue: 0,
          productCount: 0,
          products: [],
        });
      }

      const dealer = dealerSalesMap.get(dealerId);
      dealer.totalQuantity += parseInt(item.totalQuantity) || 0;
      dealer.totalValue += parseFloat(item.totalValue) || 0;
      dealer.productCount += 1;
      dealer.products.push({
        productId: item.productId,
        productName: item.productName || '未知产品',
        soldCount: parseInt(item.soldCount) || 0,
        quantity: parseInt(item.totalQuantity) || 0,
        value: parseFloat(item.totalValue) || 0,
        unitPrice: parseFloat(item.unitPrice) || 0,
      });
    });

    const storeRanking = Array.from(dealerSalesMap.values())
      .sort((a, b) => b.totalValue - a.totalValue)
      .map(dealer => ({
        ...dealer,
        avgValue:
          dealer.totalQuantity > 0
            ? Math.round(dealer.totalValue / dealer.totalQuantity)
            : 0,
      }));

    return this.ok({
      storeRanking,
      totalStores: storeRanking.length,
    });
  }

  /**
   * 获取预警统计（支持品牌筛选）
   */
  @Get('/warningStats')
  async getWarningStats(@Query('brandId') brandId?: number) {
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
          new Date(yesterday + ' 23:59:59'),
        ),
      },
    });

    const yesterdayLowStock = await this.warningWarningRepository.count({
      where: {
        warningType: 'STOCK_LOW',
        ...dealerWhere,
        triggerTime: Between(
          new Date(yesterday + ' 00:00:00'),
          new Date(yesterday + ' 23:59:59'),
        ),
      },
    });

    const yesterdaySlowMoving = await this.warningWarningRepository.count({
      where: {
        warningType: 'SLOW_MOVING',
        ...dealerWhere,
        triggerTime: Between(
          new Date(yesterday + ' 00:00:00'),
          new Date(yesterday + ' 23:59:59'),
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

    return this.ok({
      crossAreaWarnings,
      lowStockWarnings,
      slowMovingWarnings,
      crossAreaWarningChange: calculateChangeRate(
        crossAreaWarnings,
        yesterdayCrossArea,
      ),
      lowStockWarningChange: calculateChangeRate(
        lowStockWarnings,
        yesterdayLowStock,
      ),
      slowMovingWarningChange: calculateChangeRate(
        slowMovingWarnings,
        yesterdaySlowMoving,
      ),
      warningList: formattedWarningList,
    });
  }

  /**
   * 获取品牌列表（按当前用户可管理的品牌过滤）
   */
  @Get('/brandList')
  async getBrandList() {
    // 获取当前用户的品牌权限
    const admin = this.ctx?.admin as any;
    let userBrandIds: number[] = [];
    if (admin && admin.username !== 'admin') {
      const user = await this.baseSysUserEntity.findOne({ where: { id: admin.userId } });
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

    return this.ok(
      brands.map(b => ({
        label: b.name,
        value: b.id,
      })),
    );
  }

  /**
   * 生成月报
   */
  @Post('/generateMonthlyReport')
  async generateMonthlyReport(@Body() body: { reportDate: string }) {
    const { reportDate } = body;
    await this.platformDataCalculationService.generateMonthlyReport(reportDate);
    return this.ok({ message: '月报生成成功' });
  }

  // /**
  //  * 获取经销商库存统计
  //  */
  // @Get('/brand-ratio-stats')
  // async getBrandRatioStats() {
  //   const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');
  //   const latestReport = await this.platformDailyReportRepository.findOne({
  //     where: { reportDate: yesterday },
  //     order: { createTime: 'DESC' },
  //   });
  //   if (!latestReport) {
  //     return this.ok({
  //       totalBrands: 0, activeBrands: 0, brandRatio: 0,
  //       avgInventory: 0, turnoverRate: 0, inventoryTrend: 0,
  //     });
  //   }
  //   return this.ok({
  //     totalDealers: latestReport.totalDealers,
  //     activeDealers: latestReport.activeDealers,
  //     inventoryAmount: latestReport.totalDealerInventory,
  //     inventoryValue: latestReport.totalInventoryValue,
  //     avgInventory: latestReport.avgInventoryLevel,
  //     turnoverRate: latestReport.inventoryTurnoverRate,
  //     inventoryTrend: latestReport.inventoryTrend,
  //   });
  // }
  // /**
  //  * 获取预警统计数据
  //  */
  // @Get('/warning-stats')
  // async getWarningStats_() {
  //   const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');
  //   const latestReport = await this.platformDailyReportRepository.findOne({
  //     where: { reportDate: yesterday },
  //     order: { createTime: 'DESC' },
  //   });
  //   if (!latestReport) {
  //     return this.ok({
  //       urgentWarnings: 0, highWarnings: 0, normalWarnings: 0,
  //       lowStockWarnings: 0, slowMovingWarnings: 0, overstockWarnings: 0,
  //       warningTrend: 0,
  //     });
  //   }
  //   return this.ok({
  //     urgentWarnings: latestReport.urgentWarnings,
  //     highWarnings: latestReport.highWarnings,
  //     normalWarnings: latestReport.normalWarnings,
  //     lowStockWarnings: latestReport.lowStockWarnings,
  //     slowMovingWarnings: latestReport.slowMovingWarnings,
  //     overstockWarnings: latestReport.overstockWarnings,
  //     warningTrend: latestReport.warningTrend,
  //   });
  // }
  // /**
  //  * 获取品牌流转图表数据
  //  */
  // @Get('/brand-circulation-chart')
  // async getBrandCirculationChart(@Query('period') period = '30d') {
  //   const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
  //   const endDate = new Date();
  //   const startDate = subDays(endDate, days - 1);
  //   const brandFlowData = await this.brandFlowDataRepository.find({
  //     where: { dataDate: `>= ${format(startDate, 'yyyy-MM-dd')}` },
  //     order: { dataDate: 'ASC', brandName: 'ASC' },
  //   });
  //   const brandData = {};
  //   brandFlowData.forEach(item => {
  //     if (!brandData[item.brandName]) {
  //       brandData[item.brandName] = [];
  //     }
  //     brandData[item.brandName].push({
  //       date: item.dataDate, flowCount: item.dailyFlowCount,
  //       flowAmount: item.dailyFlowAmount, efficiency: item.flowEfficiency,
  //       marketShare: item.marketShare,
  //     });
  //   });
  //   return this.ok(brandData);
  // }
  // /**
  //  * 获取动销率分析数据
  //  */
  // @Get('/turnover-rate-analysis')
  // async getTurnoverRateAnalysis() {
  //   const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');
  //   const latestReport = await this.platformDailyReportRepository.findOne({
  //     where: { reportDate: yesterday },
  //     order: { createTime: 'DESC' },
  //   });
  //   const brandFlowData = await this.brandFlowDataRepository.find({
  //     where: { dataDate: yesterday },
  //     order: { brandTurnoverRate: 'DESC' },
  //     take: 10,
  //   });
  //   const overallRate = latestReport?.overallTurnoverRate || 0;
  //   const brandRanking = brandFlowData.map((item, index) => ({
  //     rank: index + 1, brandName: item.brandName,
  //     turnoverRate: item.brandTurnoverRate, marketShare: item.marketShare,
  //     trend: item.flowTrend,
  //   }));
  //   return this.ok({ overallRate, brandRanking, rateChange: latestReport?.salesTrend || 0 });
  // }
  // /**
  //  * 获取产品流转排行数据
  //  */
  // @Get('/product-flow-ranking')
  // async getProductFlowRanking(@Query('rankingType') rankingType = 'hot', @Query('limit') limit = 10) {
  //   const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');
  //   const rankings = await this.productFlowRankingRepository.find({
  //     where: { dataDate: yesterday, rankingType },
  //     order: { rankPosition: 'ASC' },
  //     take: parseInt(limit.toString()),
  //   });
  //   return this.ok(rankings.map(item => ({
  //     rank: item.rankPosition, productName: item.productName,
  //     brandName: item.brandName, category: item.productCategory,
  //     salesVolume: item.monthlySales, flowCount: item.monthlyFlowCount,
  //     turnoverRate: item.turnoverRate, marketShare: item.marketShare,
  //     rankChange: item.rankChange, trend: item.salesGrowthRate,
  //     warning: item.hasWarning ? { type: item.warningType, level: item.warningLevel } : null,
  //   })));
  // }
  // /**
  //  * ===== 前端平台数据页适配接口 =====
  //  * 生产概览
  //  */
  // @Get('/frontend/production-overview')
  // async getFrontendProductionOverview() {
  //   const data = await this.platformFrontendAdapterService.getProductionOverview();
  //   return this.ok(data);
  // }
  // @Get('/frontend/category-ratio')
  // async getFrontendCategoryRatio() {
  //   const data = await this.platformFrontendAdapterService.getCategoryRatio();
  //   return this.ok(data);
  // }
  // @Get('/frontend/product-production-top')
  // async getFrontendProductProductionTop(@Query('limit') limit = 10) {
  //   const data = await this.platformFrontendAdapterService.getProductProductionTop(Number(limit));
  //   return this.ok(data);
  // }
  // @Get('/frontend/dealer-ranking')
  // async getFrontendDealerRanking(@Query('limit') limit = 10) {
  //   const data = await this.platformFrontendAdapterService.getDealerRanking(Number(limit));
  //   return this.ok(data);
  // }
  // @Get('/frontend/store-sales-ranking')
  // async getFrontendStoreSalesRanking(@Query('limit') limit = 10) {
  //   const data = await this.platformFrontendAdapterService.getStoreSalesRanking(Number(limit));
  //   return this.ok(data);
  // }
  // @Get('/frontend/warning-latest')
  // async getFrontendWarningLatest(@Query('level') level?: string) {
  //   const data = await this.platformFrontendAdapterService.getLatestWarnings(level);
  //   return this.ok(data);
  // }
  // @Get('/frontend/warning-dealer-ranking')
  // async getFrontendWarningDealerRanking(@Query('limit') limit = 10) {
  //   const data = await this.platformFrontendAdapterService.getWarningDealerRanking(Number(limit));
  //   return this.ok(data);
  // }
  // /**
  //  * 获取库存预警面板数据
  //  */
  // @Get('/inventory-warning-panel')
  // async getInventoryWarningPanel(@Query('level') level?: string) {
  //   const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');
  //   const latestReport = await this.platformDailyReportRepository.findOne({
  //     where: { reportDate: yesterday },
  //     order: { createTime: 'DESC' },
  //   });
  //   if (!latestReport) {
  //     return this.ok({
  //       summary: { urgentCount: 0, highCount: 0, normalCount: 0, totalCount: 0 },
  //       warnings: [], trends: { urgentTrend: 0, highTrend: 0, normalTrend: 0 },
  //     });
  //   }
  //   const warnings = [
  //     { id: 1, level: 'urgent', type: 'low_stock', title: '多个产品库存告急',
  //       description: '23个产品库存低于安全线', count: latestReport.lowStockWarnings,
  //       actionRequired: true },
  //     { id: 2, level: 'high', type: 'slow_moving', title: '滞销产品预警',
  //       description: '56个产品销售缓慢需要关注', count: latestReport.slowMovingWarnings,
  //       actionRequired: true },
  //     { id: 3, level: 'normal', type: 'overstock', title: '库存积压提醒',
  //       description: '34个产品库存偏高', count: latestReport.overstockWarnings,
  //       actionRequired: false },
  //   ];
  //   const filteredWarnings = level ? warnings.filter(w => w.level === level) : warnings;
  //   return this.ok({
  //     summary: {
  //       urgentCount: latestReport.urgentWarnings,
  //       highCount: latestReport.highWarnings,
  //       normalCount: latestReport.normalWarnings,
  //       totalCount: latestReport.urgentWarnings + latestReport.highWarnings + latestReport.normalWarnings,
  //     },
  //     warnings: filteredWarnings,
  //     trends: {
  //       urgentTrend: latestReport.warningTrend,
  //       highTrend: latestReport.warningTrend * 0.8,
  //       normalTrend: latestReport.warningTrend * 0.6,
  //     },
  //   });
  // }
  // /**
  //  * 获取经销商产品分布数据
  //  */
  // @Get('/dealer-product-distribution')
  // async getDealerProductDistribution(@Query('viewType') viewType = 'map') {
  //   const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');
  //   const dealerDistributions = await this.dealerDistributionRepository.find({
  //     where: { dataDate: yesterday },
  //     order: { totalInventoryValue: 'DESC' },
  //   });
  //   if (viewType === 'map') {
  //     return this.ok({ mapData: dealerDistributions.map(item => ({
  //       dealerId: item.dealerId, dealerName: item.dealerName,
  //       province: item.province, city: item.city,
  //       longitude: item.longitude, latitude: item.latitude,
  //       inventoryValue: item.totalInventoryValue, salesVolume: item.monthlySales,
  //       dealerLevel: item.dealerLevel, operationStatus: item.operationStatus,
  //     })) });
  //   }
  //   return this.ok({ listData: dealerDistributions.map(item => ({
  //     dealerId: item.dealerId, dealerName: item.dealerName, regionName: item.regionName,
  //     inventoryCount: item.totalInventoryCount, inventoryValue: item.totalInventoryValue,
  //     monthlySales: item.monthlySales, marketShare: item.marketShare,
  //     dealerLevel: item.dealerLevel, serviceScore: item.serviceScore,
  //     totalAlerts: item.totalAlerts,
  //     trends: { inventoryTrend: item.inventoryTrend, salesTrend: item.salesTrend },
  //   })) });
  // }
  // /**
  //  * 获取区域分布统计
  //  */
  // @Get('/region-distribution')
  // async getRegionDistribution() {
  //   const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');
  //   const latestReport = await this.platformDailyReportRepository.findOne({
  //     where: { reportDate: yesterday },
  //     order: { createTime: 'DESC' },
  //   });
  //   return this.ok(latestReport?.regionDistribution || []);
  // }
  // /**
  //  * 获取品牌对比分析
  //  */
  // @Get('/brand-comparison')
  // async getBrandComparison(@Query('period') period = '30d') {
  //   const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
  //   const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');
  //   const brandData = await this.brandFlowDataRepository.find({
  //     where: { dataDate: yesterday },
  //     order: { marketShare: 'DESC' },
  //   });
  //   return this.ok(brandData.map(item => ({
  //     brandName: item.brandName, marketShare: item.marketShare,
  //     salesVolume: item.salesVolume, salesAmount: item.salesAmount,
  //     flowEfficiency: item.flowEfficiency, dealerCoverage: item.dealerCoverage,
  //     activeDealers: item.activeDealers,
  //     trends: {
  //       marketShareTrend: item.marketShareTrend,
  //       salesTrend: item.salesGrowthRate,
  //       efficiencyTrend: item.efficiencyTrend,
  //     },
  //   })));
  // }
  // /**
  //  * 获取平台总览数据（仪表板首页用）
  //  */
  // @Get('/platform-overview')
  // async getPlatformOverview() {
  //   const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');
  //   const latestReport = await this.platformDailyReportRepository.findOne({
  //     where: { reportDate: yesterday },
  //     order: { createTime: 'DESC' },
  //   });
  //   if (!latestReport) {
  //     return this.ok({
  //       summary: { totalProducts: 0, totalDealers: 0, totalSales: 0, totalRevenue: 0 },
  //       trends: { productionTrend: 0, salesTrend: 0, dealerTrend: 0, revenueTrend: 0 },
  //       alerts: { totalWarnings: 0, urgentWarnings: 0 },
  //     });
  //   }
  //   return this.ok({
  //     summary: {
  //       totalProducts: latestReport.totalProducts,
  //       totalDealers: latestReport.totalDealers,
  //       totalSales: latestReport.totalSales,
  //       totalRevenue: latestReport.totalRevenue,
  //     },
  //     trends: {
  //       productionTrend: latestReport.productionTrend,
  //       salesTrend: latestReport.salesTrend,
  //       dealerTrend: latestReport.circulationTrend,
  //       revenueTrend: latestReport.salesTrend * 1.2,
  //     },
  //     alerts: {
  //       totalWarnings: latestReport.urgentWarnings + latestReport.highWarnings + latestReport.normalWarnings,
  //       urgentWarnings: latestReport.urgentWarnings,
  //     },
  //   });
  // }
}

