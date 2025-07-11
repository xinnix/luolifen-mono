import { Provide, Controller, Get, Inject, Query } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { Repository } from 'typeorm';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { DatapanelPlatformDailyReportEntity } from '../../entity/platformDailyReport';
import { DatapanelBrandFlowDataEntity } from '../../entity/brandFlowData';
import { DatapanelProductFlowRankingEntity } from '../../entity/productFlowRanking';
import { DatapanelDealerDistributionEntity } from '../../entity/dealerDistribution';
import { format, subDays } from 'date-fns';

@Provide()
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: DatapanelPlatformDailyReportEntity,
})
export class AdminDatapanelPlatformDashboardController extends BaseController {
  @InjectEntityModel(DatapanelPlatformDailyReportEntity)
  platformDailyReportRepository: Repository<DatapanelPlatformDailyReportEntity>;

  @InjectEntityModel(DatapanelBrandFlowDataEntity)
  brandFlowDataRepository: Repository<DatapanelBrandFlowDataEntity>;

  @InjectEntityModel(DatapanelProductFlowRankingEntity)
  productFlowRankingRepository: Repository<DatapanelProductFlowRankingEntity>;

  @InjectEntityModel(DatapanelDealerDistributionEntity)
  dealerDistributionRepository: Repository<DatapanelDealerDistributionEntity>;

  /**
   * 获取生产统计数据
   */
  @Get('/production-stats')
  async getProductionStats() {
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    const latestReport = await this.platformDailyReportRepository.findOne({
      where: { reportDate: yesterday },
      order: { createTime: 'DESC' },
    });

    if (!latestReport) {
      return this.ok({
        totalProducts: 0,
        productCodes: 0,
        dailyProduction: 0,
        monthlyProduction: 0,
        productionGrowth: 0,
        capacityUtilization: 0,
      });
    }

    return this.ok({
      totalProducts: latestReport.totalProducts,
      productCodes: latestReport.totalProductCodes,
      dailyProduction: latestReport.dailyProduction,
      monthlyProduction: latestReport.monthlyProduction,
      productionGrowth: latestReport.productionGrowthRate,
      capacityUtilization: latestReport.capacityUtilization,
    });
  }

  /**
   * 获取流转统计数据
   */
  @Get('/circulation-stats')
  async getCirculationStats() {
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    const latestReport = await this.platformDailyReportRepository.findOne({
      where: { reportDate: yesterday },
      order: { createTime: 'DESC' },
    });

    if (!latestReport) {
      return this.ok({
        circulationCount: 0,
        totalTransfers: 0,
        monthlyTransfers: 0,
        avgFlowSpeed: 0,
        flowEfficiency: 0,
        circulationTrend: 0,
      });
    }

    return this.ok({
      circulationCount: latestReport.productsInCirculation,
      totalTransfers: latestReport.dailyTransfers,
      monthlyTransfers: latestReport.monthlyTransfers,
      avgFlowSpeed: latestReport.avgFlowSpeed,
      flowEfficiency: latestReport.flowEfficiency,
      circulationTrend: latestReport.circulationTrend,
    });
  }

  /**
   * 获取经销商库存统计
   */
  @Get('/dealer-inventory-stats')
  async getDealerInventoryStats() {
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    const latestReport = await this.platformDailyReportRepository.findOne({
      where: { reportDate: yesterday },
      order: { createTime: 'DESC' },
    });

    if (!latestReport) {
      return this.ok({
        totalDealers: 0,
        activeDealers: 0,
        inventoryAmount: 0,
        inventoryValue: 0,
        avgInventory: 0,
        turnoverRate: 0,
        inventoryTrend: 0,
      });
    }

    return this.ok({
      totalDealers: latestReport.totalDealers,
      activeDealers: latestReport.activeDealers,
      inventoryAmount: latestReport.totalDealerInventory,
      inventoryValue: latestReport.totalInventoryValue,
      avgInventory: latestReport.avgInventoryLevel,
      turnoverRate: latestReport.inventoryTurnoverRate,
      inventoryTrend: latestReport.inventoryTrend,
    });
  }

  /**
   * 获取预警统计数据
   */
  @Get('/warning-stats')
  async getWarningStats() {
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    const latestReport = await this.platformDailyReportRepository.findOne({
      where: { reportDate: yesterday },
      order: { createTime: 'DESC' },
    });

    if (!latestReport) {
      return this.ok({
        urgentWarnings: 0,
        highWarnings: 0,
        normalWarnings: 0,
        lowStockWarnings: 0,
        slowMovingWarnings: 0,
        overstockWarnings: 0,
        warningTrend: 0,
      });
    }

    return this.ok({
      urgentWarnings: latestReport.urgentWarnings,
      highWarnings: latestReport.highWarnings,
      normalWarnings: latestReport.normalWarnings,
      lowStockWarnings: latestReport.lowStockWarnings,
      slowMovingWarnings: latestReport.slowMovingWarnings,
      overstockWarnings: latestReport.overstockWarnings,
      warningTrend: latestReport.warningTrend,
    });
  }

  /**
   * 获取品牌流转图表数据
   */
  @Get('/brand-circulation-chart')
  async getBrandCirculationChart(@Query('period') period = '30d') {
    const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
    const endDate = new Date();
    const startDate = subDays(endDate, days - 1);

    const brandFlowData = await this.brandFlowDataRepository.find({
      where: {
        dataDate: `>= ${format(startDate, 'yyyy-MM-dd')}`,
      },
      order: { dataDate: 'ASC', brandName: 'ASC' },
    });

    // 按品牌分组数据
    const brandData = {};
    brandFlowData.forEach(item => {
      if (!brandData[item.brandName]) {
        brandData[item.brandName] = [];
      }
      brandData[item.brandName].push({
        date: item.dataDate,
        flowCount: item.dailyFlowCount,
        flowAmount: item.dailyFlowAmount,
        efficiency: item.flowEfficiency,
        marketShare: item.marketShare,
      });
    });

    return this.ok(brandData);
  }

  /**
   * 获取动销率分析数据
   */
  @Get('/turnover-rate-analysis')
  async getTurnoverRateAnalysis() {
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    // 获取平台整体动销率
    const latestReport = await this.platformDailyReportRepository.findOne({
      where: { reportDate: yesterday },
      order: { createTime: 'DESC' },
    });

    // 获取品牌动销率排行
    const brandFlowData = await this.brandFlowDataRepository.find({
      where: { dataDate: yesterday },
      order: { brandTurnoverRate: 'DESC' },
      take: 10,
    });

    const overallRate = latestReport?.overallTurnoverRate || 0;
    const brandRanking = brandFlowData.map((item, index) => ({
      rank: index + 1,
      brandName: item.brandName,
      turnoverRate: item.brandTurnoverRate,
      marketShare: item.marketShare,
      trend: item.flowTrend,
    }));

    return this.ok({
      overallRate,
      brandRanking,
      rateChange: latestReport?.salesTrend || 0,
    });
  }

  /**
   * 获取产品流转排行数据
   */
  @Get('/product-flow-ranking')
  async getProductFlowRanking(
    @Query('rankingType') rankingType = 'hot',
    @Query('limit') limit = 10
  ) {
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    const rankings = await this.productFlowRankingRepository.find({
      where: { 
        dataDate: yesterday, 
        rankingType 
      },
      order: { rankPosition: 'ASC' },
      take: parseInt(limit.toString()),
    });

    const products = rankings.map(item => ({
      rank: item.rankPosition,
      productName: item.productName,
      brandName: item.brandName,
      category: item.productCategory,
      salesVolume: item.monthlySales,
      flowCount: item.monthlyFlowCount,
      turnoverRate: item.turnoverRate,
      marketShare: item.marketShare,
      rankChange: item.rankChange,
      trend: item.salesGrowthRate,
      warning: item.hasWarning ? {
        type: item.warningType,
        level: item.warningLevel,
      } : null,
    }));

    return this.ok(products);
  }

  /**
   * 获取库存预警面板数据
   */
  @Get('/inventory-warning-panel')
  async getInventoryWarningPanel(@Query('level') level?: string) {
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    const latestReport = await this.platformDailyReportRepository.findOne({
      where: { reportDate: yesterday },
      order: { createTime: 'DESC' },
    });

    if (!latestReport) {
      return this.ok({
        summary: {
          urgentCount: 0,
          highCount: 0,
          normalCount: 0,
          totalCount: 0,
        },
        warnings: [],
        trends: {
          urgentTrend: 0,
          highTrend: 0,
          normalTrend: 0,
        },
      });
    }

    // 模拟预警详情数据
    const warnings = [
      {
        id: 1,
        level: 'urgent',
        type: 'low_stock',
        title: '多个产品库存告急',
        description: '23个产品库存低于安全线',
        count: latestReport.lowStockWarnings,
        actionRequired: true,
      },
      {
        id: 2,
        level: 'high',
        type: 'slow_moving',
        title: '滞销产品预警',
        description: '56个产品销售缓慢需要关注',
        count: latestReport.slowMovingWarnings,
        actionRequired: true,
      },
      {
        id: 3,
        level: 'normal',
        type: 'overstock',
        title: '库存积压提醒',
        description: '34个产品库存偏高',
        count: latestReport.overstockWarnings,
        actionRequired: false,
      },
    ];

    const filteredWarnings = level 
      ? warnings.filter(w => w.level === level)
      : warnings;

    return this.ok({
      summary: {
        urgentCount: latestReport.urgentWarnings,
        highCount: latestReport.highWarnings,
        normalCount: latestReport.normalWarnings,
        totalCount: latestReport.urgentWarnings + latestReport.highWarnings + latestReport.normalWarnings,
      },
      warnings: filteredWarnings,
      trends: {
        urgentTrend: latestReport.warningTrend,
        highTrend: latestReport.warningTrend * 0.8,
        normalTrend: latestReport.warningTrend * 0.6,
      },
    });
  }

  /**
   * 获取经销商产品分布数据
   */
  @Get('/dealer-product-distribution')
  async getDealerProductDistribution(@Query('viewType') viewType = 'map') {
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    const dealerDistributions = await this.dealerDistributionRepository.find({
      where: { dataDate: yesterday },
      order: { totalInventoryValue: 'DESC' },
    });

    if (viewType === 'map') {
      // 地图视图数据
      const mapData = dealerDistributions.map(item => ({
        dealerId: item.dealerId,
        dealerName: item.dealerName,
        province: item.province,
        city: item.city,
        longitude: item.longitude,
        latitude: item.latitude,
        inventoryValue: item.totalInventoryValue,
        salesVolume: item.monthlySales,
        dealerLevel: item.dealerLevel,
        operationStatus: item.operationStatus,
      }));

      return this.ok({ mapData });
    } else {
      // 列表视图数据
      const listData = dealerDistributions.map(item => ({
        dealerId: item.dealerId,
        dealerName: item.dealerName,
        regionName: item.regionName,
        inventoryCount: item.totalInventoryCount,
        inventoryValue: item.totalInventoryValue,
        monthlySales: item.monthlySales,
        marketShare: item.marketShare,
        dealerLevel: item.dealerLevel,
        serviceScore: item.serviceScore,
        totalAlerts: item.totalAlerts,
        trends: {
          inventoryTrend: item.inventoryTrend,
          salesTrend: item.salesTrend,
        },
      }));

      return this.ok({ listData });
    }
  }

  /**
   * 获取区域分布统计
   */
  @Get('/region-distribution')
  async getRegionDistribution() {
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    const latestReport = await this.platformDailyReportRepository.findOne({
      where: { reportDate: yesterday },
      order: { createTime: 'DESC' },
    });

    const regionData = latestReport?.regionDistribution || [];

    return this.ok(regionData);
  }

  /**
   * 获取品牌对比分析
   */
  @Get('/brand-comparison')
  async getBrandComparison(@Query('period') period = '30d') {
    const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
    const endDate = new Date();
    const startDate = subDays(endDate, days - 1);

    const brandData = await this.brandFlowDataRepository.find({
      where: {
        dataDate: format(subDays(new Date(), 1), 'yyyy-MM-dd'),
      },
      order: { marketShare: 'DESC' },
    });

    const comparison = brandData.map(item => ({
      brandName: item.brandName,
      marketShare: item.marketShare,
      salesVolume: item.salesVolume,
      salesAmount: item.salesAmount,
      flowEfficiency: item.flowEfficiency,
      dealerCoverage: item.dealerCoverage,
      activeDealers: item.activeDealers,
      trends: {
        marketShareTrend: item.marketShareTrend,
        salesTrend: item.salesGrowthRate,
        efficiencyTrend: item.efficiencyTrend,
      },
    }));

    return this.ok(comparison);
  }

  /**
   * 获取平台总览数据（仪表板首页用）
   */
  @Get('/platform-overview')
  async getPlatformOverview() {
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    const latestReport = await this.platformDailyReportRepository.findOne({
      where: { reportDate: yesterday },
      order: { createTime: 'DESC' },
    });

    if (!latestReport) {
      return this.ok({
        summary: {
          totalProducts: 0,
          totalDealers: 0,
          totalSales: 0,
          totalRevenue: 0,
        },
        trends: {
          productionTrend: 0,
          salesTrend: 0,
          dealerTrend: 0,
          revenueTrend: 0,
        },
        alerts: {
          totalWarnings: 0,
          urgentWarnings: 0,
        },
      });
    }

    return this.ok({
      summary: {
        totalProducts: latestReport.totalProducts,
        totalDealers: latestReport.totalDealers,
        totalSales: latestReport.totalSales,
        totalRevenue: latestReport.totalRevenue,
      },
      trends: {
        productionTrend: latestReport.productionTrend,
        salesTrend: latestReport.salesTrend,
        dealerTrend: latestReport.circulationTrend,
        revenueTrend: latestReport.salesTrend * 1.2, // 简单估算
      },
      alerts: {
        totalWarnings: latestReport.urgentWarnings + latestReport.highWarnings + latestReport.normalWarnings,
        urgentWarnings: latestReport.urgentWarnings,
      },
    });
  }
}