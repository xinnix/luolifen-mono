import {
  Provide,
  Controller,
  Get,
  Inject,
  Query,
  Post,
  Body,
} from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { Repository, Between } from 'typeorm';
import { InjectEntityModel } from '@midwayjs/typeorm';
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

  @Inject()
  platformDataCalculationService: PlatformDataCalculationService;

  /**
   * 获取生产统计数据
   */
  @Get('/productionStats')
  async getProductionStats() {
    const now = new Date();
    const currentMonthStart = startOfMonth(now);
    const currentMonthEnd = endOfMonth(now);
    const lastMonthStart = startOfMonth(subMonths(now, 1));
    const lastMonthEnd = endOfMonth(subMonths(now, 1));

    // 累计生产数量 - status为1的itemcode记录
    const totalProductsCount = await this.itemCodeCodeRepository.count({
      where: { status: 1 },
    });

    // 生产总值 - 基于产品价格计算
    const productionValueQuery = await this.itemCodeCodeRepository
      .createQueryBuilder('code')
      .leftJoin(ProductProductEntity, 'product', 'product.id = code.productId')
      .select('SUM(product.price)', 'totalValue')
      .where('code.status = :status', { status: 1 })
      .getRawOne();

    const totalProductsValue = productionValueQuery?.totalValue || 0;

    // 平均单价
    const avgProductValue =
      totalProductsCount > 0 ? totalProductsValue / totalProductsCount : 0;

    // 本月生产数量 - 基于bindTime筛选
    const curMonthProductionCount = await this.itemCodeCodeRepository.count({
      where: {
        status: 1,
        bindTime: Between(currentMonthStart, currentMonthEnd),
      },
    });

    // 本月生产总值
    const curMonthValueQuery = await this.itemCodeCodeRepository
      .createQueryBuilder('code')
      .leftJoin(ProductProductEntity, 'product', 'product.id = code.productId')
      .select('SUM(product.price)', 'totalValue')
      .where('code.status = :status', { status: 1 })
      .andWhere('code.bindTime >= :start', { start: currentMonthStart })
      .andWhere('code.bindTime <= :end', { end: currentMonthEnd })
      .getRawOne();

    const curMonthProductionValue = curMonthValueQuery?.totalValue || 0;

    // 上月生产数量
    const lastMonthProductionCount = await this.itemCodeCodeRepository.count({
      where: {
        status: 1,
        bindTime: Between(lastMonthStart, lastMonthEnd),
      },
    });

    // 上月生产总值
    const lastMonthValueQuery = await this.itemCodeCodeRepository
      .createQueryBuilder('code')
      .leftJoin(ProductProductEntity, 'product', 'product.id = code.productId')
      .select('SUM(product.price)', 'totalValue')
      .where('code.status = :status', { status: 1 })
      .andWhere('code.bindTime >= :start', { start: lastMonthStart })
      .andWhere('code.bindTime <= :end', { end: lastMonthEnd })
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

    // 各品牌生产数量统计（用于饼状图）
    const brandProductionStats = await this.itemCodeCodeRepository
      .createQueryBuilder('code')
      .leftJoin(BrandBrandEntity, 'brand', 'brand.id = code.brandId')
      .select('brand.name', 'brandName')
      .addSelect('COUNT(code.id)', 'count')
      .where('code.status = :status', { status: 1 })
      .groupBy('code.brandId')
      .orderBy('COUNT(code.id)', 'DESC')
      .getRawMany();

    // 计算品牌生产比例
    const brandDistribution = brandProductionStats.map(item => ({
      name: item.brandName || '未知品牌',
      count: parseInt(item.count),
      value: parseFloat(item.totalValue) || 0,
      percent:
        totalProductsCount > 0
          ? Math.round((parseInt(item.count) / totalProductsCount) * 100)
          : 0,
    }));

    // 生产数量排名前十的产品
    const topProducedProducts = await this.itemCodeCodeRepository
      .createQueryBuilder('code')
      .leftJoin(ProductProductEntity, 'product', 'product.id = code.productId')
      .select('product.name', 'productName')
      .addSelect('product.brandName', 'brandName')
      .addSelect('COUNT(code.id)', 'count')
      .addSelect('SUM(product.price)', 'totalValue')
      .addSelect('product.price', 'unitPrice')
      .where('code.status = :status', { status: 1 })
      .groupBy('product.id, product.name, product.brandName, product.price')
      .orderBy('COUNT(code.id)', 'DESC')
      .limit(10)
      .getRawMany();

    // 格式化产品排名数据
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
   * 获取生产趋势，通过获取月报数据
   */
  @Get('/productionTrand')
  async getProductionTrand() {
    // 获取当前日期
    const now = new Date();

    // 计算12个月前的日期
    const twelveMonthsAgo = subMonths(now, 12);

    // 获取近12个月的月报数据
    const monthlyReports = await this.platformMonthlyReportRepository.find({
      where: {
        reportDate: Between(
          format(twelveMonthsAgo, 'yyyy-MM-dd'),
          format(now, 'yyyy-MM-dd')
        ),
      },
      order: {
        reportDate: 'ASC',
      },
    });

    // 格式化数据为前端需要的格式
    const formattedData = monthlyReports.map(report => ({
      month: report.reportDate.substring(0, 7), // 提取YYYY-MM格式
      genCodesCount: report.genCodesCount,
      bindProductsCount: report.bindProductsCount,
      bindProductsValue: report.bindProductsValue,
      salesCount: report.salesCount,
      salesValue: report.salesValue,
    }));

    return this.ok(formattedData);
  }

  /**
   * 获取经销商统计
   */
  @Get('/dealerStats')
  async getDealerStats() {
    const totalDealerCount = await this.dealerDealerEntityRepository.count();
    const areaDealerCount = await this.dealerDealerEntityRepository.count({
      where: { level: 1 },
    });
    const shopDealerCount = await this.dealerDealerEntityRepository.count({
      where: { level: 2 },
    });

    return {
      totalDealerCount: totalDealerCount - 1,
      areaDealerCount,
      shopDealerCount,
      activeDealerCount: totalDealerCount - 1,
    };
  }

  @Get('/dealerAccStoreRank')
  async getDealerAccStoreRank() {
    // 获取经销商累计进货排行
    const dealerRankingData = await this.inventoryStockRepository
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
      .where('dealer.level = :level', { level: 1 })
      .groupBy('stock.dealerId, stock.dealerName')
      .orderBy('SUM(stock.totalProductionQuantity)', 'DESC')
      .getRawMany();

    // 格式化数据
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

    return this.ok({
      dealerRanking,
      totalDealers: dealerRanking.length,
    });
  }

  @Get('/storeSaleRank')
  async getStoreSaleRank() {
    // 获取门店销售排行 - 基于已售出的产品码统计
    const storeRankingData = await this.itemCodeCodeRepository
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
      .andWhere('code.currentDealerId IS NOT NULL')
      .groupBy(
        'code.currentDealerId, code.currentDealerName, code.productId, product.name, product.price'
      )
      .orderBy('SUM(code.productQuantity * product.price)', 'DESC')
      .getRawMany();

    // 按经销商汇总数据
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

    // 转换为数组并排序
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

  @Get('/warningStats')
  async getWarningStats() {
    // 获取预警统计数据
    const now = new Date();
    const yesterday = format(subDays(now, 1), 'yyyy-MM-dd');

    // 统计窜货预警（未处理）
    const crossAreaWarnings = await this.warningWarningRepository.count({
      where: {
        warningType: 'CROSS_AREA',
        status: 0, // 未处理
      },
    });

    // 统计低库存预警（未处理）
    const lowStockWarnings = await this.warningWarningRepository.count({
      where: {
        warningType: 'STOCK_LOW',
        status: 0, // 未处理
      },
    });

    // 统计滞销预警（未处理）
    const slowMovingWarnings = await this.warningWarningRepository.count({
      where: {
        warningType: 'SLOW_MOVING',
        status: 0, // 未处理
      },
    });

    // 计算昨天的预警数量（用于计算变化率）
    const yesterdayCrossArea = await this.warningWarningRepository.count({
      where: {
        warningType: 'CROSS_AREA',
        triggerTime: Between(
          new Date(yesterday + ' 00:00:00'),
          new Date(yesterday + ' 23:59:59')
        ),
      },
    });

    const yesterdayLowStock = await this.warningWarningRepository.count({
      where: {
        warningType: 'STOCK_LOW',
        triggerTime: Between(
          new Date(yesterday + ' 00:00:00'),
          new Date(yesterday + ' 23:59:59')
        ),
      },
    });

    const yesterdaySlowMoving = await this.warningWarningRepository.count({
      where: {
        warningType: 'SLOW_MOVING',
        triggerTime: Between(
          new Date(yesterday + ' 00:00:00'),
          new Date(yesterday + ' 23:59:59')
        ),
      },
    });

    // 计算变化率
    const calculateChangeRate = (current: number, previous: number) => {
      if (previous === 0) return current > 0 ? 100 : 0;
      return Math.round(((current - previous) / previous) * 100 * 100) / 100;
    };

    // 获取预警列表（最近10条未处理的预警）
    const warningList = await this.warningWarningRepository.find({
      where: {
        status: 0, // 未处理
      },
      order: {
        triggerTime: 'DESC',
      },
      take: 10,
    });

    // 格式化预警列表
    const formattedWarningList = warningList.map(warning => ({
      id: warning.id,
      dealerId: warning.dealerId,
      dealerName: warning.dealerName,
      warningType: warning.warningType,
      level: warning.level,
      detail: warning.detail,
      triggerTime: warning.triggerTime,
      status: warning.status,
      // 预警类型标签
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
      // 等级标签
      levelLabel:
        warning.level === 1 ? '紧急' : warning.level === 2 ? '重要' : '一般',
    }));

    return this.ok({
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
    });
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
  //       totalBrands: 0,
  //       activeBrands: 0,
  //       brandRatio: 0,
  //       avgInventory: 0,
  //       turnoverRate: 0,
  //       inventoryTrend: 0,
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
  // async getWarningStats() {
  //   const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');
  //   const latestReport = await this.platformDailyReportRepository.findOne({
  //     where: { reportDate: yesterday },
  //     order: { createTime: 'DESC' },
  //   });
  //   if (!latestReport) {
  //     return this.ok({
  //       urgentWarnings: 0,
  //       highWarnings: 0,
  //       normalWarnings: 0,
  //       lowStockWarnings: 0,
  //       slowMovingWarnings: 0,
  //       overstockWarnings: 0,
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
  //     where: {
  //       dataDate: `>= ${format(startDate, 'yyyy-MM-dd')}`,
  //     },
  //     order: { dataDate: 'ASC', brandName: 'ASC' },
  //   });
  //   // 按品牌分组数据
  //   const brandData = {};
  //   brandFlowData.forEach(item => {
  //     if (!brandData[item.brandName]) {
  //       brandData[item.brandName] = [];
  //     }
  //     brandData[item.brandName].push({
  //       date: item.dataDate,
  //       flowCount: item.dailyFlowCount,
  //       flowAmount: item.dailyFlowAmount,
  //       efficiency: item.flowEfficiency,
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
  //   // 获取平台整体动销率
  //   const latestReport = await this.platformDailyReportRepository.findOne({
  //     where: { reportDate: yesterday },
  //     order: { createTime: 'DESC' },
  //   });
  //   // 获取品牌动销率排行
  //   const brandFlowData = await this.brandFlowDataRepository.find({
  //     where: { dataDate: yesterday },
  //     order: { brandTurnoverRate: 'DESC' },
  //     take: 10,
  //   });
  //   const overallRate = latestReport?.overallTurnoverRate || 0;
  //   const brandRanking = brandFlowData.map((item, index) => ({
  //     rank: index + 1,
  //     brandName: item.brandName,
  //     turnoverRate: item.brandTurnoverRate,
  //     marketShare: item.marketShare,
  //     trend: item.flowTrend,
  //   }));
  //   return this.ok({
  //     overallRate,
  //     brandRanking,
  //     rateChange: latestReport?.salesTrend || 0,
  //   });
  // }
  // /**
  //  * 获取产品流转排行数据
  //  */
  // @Get('/product-flow-ranking')
  // async getProductFlowRanking(
  //   @Query('rankingType') rankingType = 'hot',
  //   @Query('limit') limit = 10
  // ) {
  //   const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');
  //   const rankings = await this.productFlowRankingRepository.find({
  //     where: {
  //       dataDate: yesterday,
  //       rankingType,
  //     },
  //     order: { rankPosition: 'ASC' },
  //     take: parseInt(limit.toString()),
  //   });
  //   const products = rankings.map(item => ({
  //     rank: item.rankPosition,
  //     productName: item.productName,
  //     brandName: item.brandName,
  //     category: item.productCategory,
  //     salesVolume: item.monthlySales,
  //     flowCount: item.monthlyFlowCount,
  //     turnoverRate: item.turnoverRate,
  //     marketShare: item.marketShare,
  //     rankChange: item.rankChange,
  //     trend: item.salesGrowthRate,
  //     warning: item.hasWarning
  //       ? {
  //           type: item.warningType,
  //           level: item.warningLevel,
  //         }
  //       : null,
  //   }));
  //   return this.ok(products);
  // }
  // /**
  //  * ===== 前端平台数据页适配接口 =====
  //  * 生产概览（含当月数据、环比、近12月趋势）
  //  */
  // @Get('/frontend/production-overview')
  // async getFrontendProductionOverview() {
  //   const data =
  //     await this.platformFrontendAdapterService.getProductionOverview();
  //   return this.ok(data);
  // }
  // /**
  //  * 分类占比（平台维度，按当月销量占比估算）
  //  */
  // @Get('/frontend/category-ratio')
  // async getFrontendCategoryRatio() {
  //   const data = await this.platformFrontendAdapterService.getCategoryRatio();
  //   return this.ok(data);
  // }
  // /**
  //  * 产量排行 TopN（按当月流转数量近似产量）
  //  */
  // @Get('/frontend/product-production-top')
  // async getFrontendProductProductionTop(@Query('limit') limit = 10) {
  //   const data =
  //     await this.platformFrontendAdapterService.getProductProductionTop(
  //       Number(limit)
  //     );
  //   return this.ok(data);
  // }
  // /**
  //  * 次级经销商排行（库存价值）
  //  */
  // @Get('/frontend/dealer-ranking')
  // async getFrontendDealerRanking(@Query('limit') limit = 10) {
  //   const data = await this.platformFrontendAdapterService.getDealerRanking(
  //     Number(limit)
  //   );
  //   return this.ok(data);
  // }
  // /**
  //  * 门店销售排行（本月销量/销售额）
  //  */
  // @Get('/frontend/store-sales-ranking')
  // async getFrontendStoreSalesRanking(@Query('limit') limit = 10) {
  //   const data = await this.platformFrontendAdapterService.getStoreSalesRanking(
  //     Number(limit)
  //   );
  //   return this.ok(data);
  // }
  // /**
  //  * 前端适配：最新预警展示
  //  */
  // @Get('/frontend/warning-latest')
  // async getFrontendWarningLatest(@Query('level') level?: string) {
  //   const data = await this.platformFrontendAdapterService.getLatestWarnings(
  //     level
  //   );
  //   return this.ok(data);
  // }
  // /**
  //  * 前端适配：经销商预警排行
  //  */
  // @Get('/frontend/warning-dealer-ranking')
  // async getFrontendWarningDealerRanking(@Query('limit') limit = 10) {
  //   const data =
  //     await this.platformFrontendAdapterService.getWarningDealerRanking(
  //       Number(limit)
  //     );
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
  //       summary: {
  //         urgentCount: 0,
  //         highCount: 0,
  //         normalCount: 0,
  //         totalCount: 0,
  //       },
  //       warnings: [],
  //       trends: {
  //         urgentTrend: 0,
  //         highTrend: 0,
  //         normalTrend: 0,
  //       },
  //     });
  //   }
  //   // 模拟预警详情数据
  //   const warnings = [
  //     {
  //       id: 1,
  //       level: 'urgent',
  //       type: 'low_stock',
  //       title: '多个产品库存告急',
  //       description: '23个产品库存低于安全线',
  //       count: latestReport.lowStockWarnings,
  //       actionRequired: true,
  //     },
  //     {
  //       id: 2,
  //       level: 'high',
  //       type: 'slow_moving',
  //       title: '滞销产品预警',
  //       description: '56个产品销售缓慢需要关注',
  //       count: latestReport.slowMovingWarnings,
  //       actionRequired: true,
  //     },
  //     {
  //       id: 3,
  //       level: 'normal',
  //       type: 'overstock',
  //       title: '库存积压提醒',
  //       description: '34个产品库存偏高',
  //       count: latestReport.overstockWarnings,
  //       actionRequired: false,
  //     },
  //   ];
  //   const filteredWarnings = level
  //     ? warnings.filter(w => w.level === level)
  //     : warnings;
  //   return this.ok({
  //     summary: {
  //       urgentCount: latestReport.urgentWarnings,
  //       highCount: latestReport.highWarnings,
  //       normalCount: latestReport.normalWarnings,
  //       totalCount:
  //         latestReport.urgentWarnings +
  //         latestReport.highWarnings +
  //         latestReport.normalWarnings,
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
  //     // 地图视图数据
  //     const mapData = dealerDistributions.map(item => ({
  //       dealerId: item.dealerId,
  //       dealerName: item.dealerName,
  //       province: item.province,
  //       city: item.city,
  //       longitude: item.longitude,
  //       latitude: item.latitude,
  //       inventoryValue: item.totalInventoryValue,
  //       salesVolume: item.monthlySales,
  //       dealerLevel: item.dealerLevel,
  //       operationStatus: item.operationStatus,
  //     }));
  //     return this.ok({ mapData });
  //   } else {
  //     // 列表视图数据
  //     const listData = dealerDistributions.map(item => ({
  //       dealerId: item.dealerId,
  //       dealerName: item.dealerName,
  //       regionName: item.regionName,
  //       inventoryCount: item.totalInventoryCount,
  //       inventoryValue: item.totalInventoryValue,
  //       monthlySales: item.monthlySales,
  //       marketShare: item.marketShare,
  //       dealerLevel: item.dealerLevel,
  //       serviceScore: item.serviceScore,
  //       totalAlerts: item.totalAlerts,
  //       trends: {
  //         inventoryTrend: item.inventoryTrend,
  //         salesTrend: item.salesTrend,
  //       },
  //     }));
  //     return this.ok({ listData });
  //   }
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
  //   const regionData = latestReport?.regionDistribution || [];
  //   return this.ok(regionData);
  // }
  // /**
  //  * 获取品牌对比分析
  //  */
  // @Get('/brand-comparison')
  // async getBrandComparison(@Query('period') period = '30d') {
  //   const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
  //   const endDate = new Date();
  //   const startDate = subDays(endDate, days - 1);
  //   const brandData = await this.brandFlowDataRepository.find({
  //     where: {
  //       dataDate: format(subDays(new Date(), 1), 'yyyy-MM-dd'),
  //     },
  //     order: { marketShare: 'DESC' },
  //   });
  //   const comparison = brandData.map(item => ({
  //     brandName: item.brandName,
  //     marketShare: item.marketShare,
  //     salesVolume: item.salesVolume,
  //     salesAmount: item.salesAmount,
  //     flowEfficiency: item.flowEfficiency,
  //     dealerCoverage: item.dealerCoverage,
  //     activeDealers: item.activeDealers,
  //     trends: {
  //       marketShareTrend: item.marketShareTrend,
  //       salesTrend: item.salesGrowthRate,
  //       efficiencyTrend: item.efficiencyTrend,
  //     },
  //   }));
  //   return this.ok(comparison);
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
  //       summary: {
  //         totalProducts: 0,
  //         totalDealers: 0,
  //         totalSales: 0,
  //         totalRevenue: 0,
  //       },
  //       trends: {
  //         productionTrend: 0,
  //         salesTrend: 0,
  //         dealerTrend: 0,
  //         revenueTrend: 0,
  //       },
  //       alerts: {
  //         totalWarnings: 0,
  //         urgentWarnings: 0,
  //       },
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
  //       revenueTrend: latestReport.salesTrend * 1.2, // 简单估算
  //     },
  //     alerts: {
  //       totalWarnings:
  //         latestReport.urgentWarnings +
  //         latestReport.highWarnings +
  //         latestReport.normalWarnings,
  //       urgentWarnings: latestReport.urgentWarnings,
  //     },
  //   });
  // }
}
