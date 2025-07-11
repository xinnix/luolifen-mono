import { Provide, Controller, Get, Inject, Query } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { Repository } from 'typeorm';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { DatapanelDealerDailyReportEntity } from '../../entity/dealerDailyReport';
import { DatapanelDealerTrendDataEntity } from '../../entity/dealerTrendData';
import { DatapanelProductSalesAnalysisEntity } from '../../entity/productSalesAnalysis';
import { DatapanelInventoryAlertEntity } from '../../entity/inventoryAlert';
import { format, subDays } from 'date-fns';

@Provide()
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: DatapanelDealerDailyReportEntity,
})
export class AdminDatapanelDealerDashboardController extends BaseController {
  @InjectEntityModel(DatapanelDealerDailyReportEntity)
  dealerDailyReportRepository: Repository<DatapanelDealerDailyReportEntity>;

  @InjectEntityModel(DatapanelDealerTrendDataEntity)
  dealerTrendDataRepository: Repository<DatapanelDealerTrendDataEntity>;

  @InjectEntityModel(DatapanelProductSalesAnalysisEntity)
  productSalesAnalysisRepository: Repository<DatapanelProductSalesAnalysisEntity>;

  @InjectEntityModel(DatapanelInventoryAlertEntity)
  inventoryAlertRepository: Repository<DatapanelInventoryAlertEntity>;

  /**
   * 获取经销商概览数据
   */
  @Get('/overview')
  async getDealerOverview(@Query('dealerId') dealerId: number) {
    const today = format(new Date(), 'yyyy-MM-dd');
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    // 获取最新的日报数据
    const latestReport = await this.dealerDailyReportRepository.findOne({
      where: { dealerId, reportDate: yesterday },
      order: { createTime: 'DESC' },
    });

    if (!latestReport) {
      return this.ok({
        totalSku: 0,
        totalInventory: 0,
        totalInventoryValue: 0,
        stockDistribution: { normal: 0, low: 0, out: 0 },
      });
    }

    return this.ok({
      totalSku: latestReport.totalSku,
      totalInventory: latestReport.totalInventory,
      totalInventoryValue: latestReport.totalInventoryValue,
      stockDistribution: {
        normal: latestReport.normalStockSku,
        low: latestReport.lowStockSku,
        out: latestReport.outOfStockSku,
      },
      trends: {
        skuGrowth: latestReport.skuGrowthRate,
        inventoryChange: latestReport.inventoryChangeRate,
      },
    });
  }

  /**
   * 获取进出库流水统计
   */
  @Get('/flow-statistics')
  async getFlowStatistics(@Query('dealerId') dealerId: number) {
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    const latestReport = await this.dealerDailyReportRepository.findOne({
      where: { dealerId, reportDate: yesterday },
      order: { createTime: 'DESC' },
    });

    if (!latestReport) {
      return this.ok({
        dailyInbound: 0,
        dailyOutbound: 0,
        monthlyInbound: 0,
        monthlyOutbound: 0,
        inboundRatio: 0,
        outboundRatio: 0,
      });
    }

    return this.ok({
      dailyInbound: latestReport.dailyInbound,
      dailyOutbound: latestReport.dailyOutbound,
      monthlyInbound: latestReport.monthlyInbound,
      monthlyOutbound: latestReport.monthlyOutbound,
      inboundRatio: latestReport.inboundRatio,
      outboundRatio: latestReport.outboundRatio,
    });
  }

  /**
   * 获取销售业绩数据
   */
  @Get('/sales-performance')
  async getSalesPerformance(@Query('dealerId') dealerId: number) {
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    const latestReport = await this.dealerDailyReportRepository.findOne({
      where: { dealerId, reportDate: yesterday },
      order: { createTime: 'DESC' },
    });

    if (!latestReport) {
      return this.ok({
        dailySales: 0,
        dailyRevenue: 0,
        turnoverRate: 0,
        categoryBreakdown: [],
        trends: { salesGrowth: 0, revenueGrowth: 0, turnoverChange: 0 },
      });
    }

    return this.ok({
      dailySales: latestReport.dailySales,
      dailyRevenue: latestReport.dailyRevenue,
      turnoverRate: latestReport.turnoverRate,
      categoryBreakdown: latestReport.categoryStats || [],
      trends: {
        salesGrowth: latestReport.salesGrowthRate,
        revenueGrowth: latestReport.revenueGrowthRate,
        turnoverChange: latestReport.turnoverRateChange,
      },
    });
  }

  /**
   * 获取转运状态数据
   */
  @Get('/transfer-status')
  async getTransferStatus(@Query('dealerId') dealerId: number) {
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    const latestReport = await this.dealerDailyReportRepository.findOne({
      where: { dealerId, reportDate: yesterday },
      order: { createTime: 'DESC' },
    });

    if (!latestReport) {
      return this.ok({
        inTransit: 0,
        completed: 0,
        pending: 0,
        arrived: 0,
        delayed: 0,
        avgTime: 0,
      });
    }

    return this.ok({
      inTransit: latestReport.transferInTransit,
      completed: latestReport.transferCompleted,
      pending: latestReport.pendingShipment,
      arrived: latestReport.arrivedOrders,
      delayed: latestReport.delayedOrders,
      avgTime: latestReport.avgTransferTime,
    });
  }

  /**
   * 获取库存趋势图表数据
   */
  @Get('/inventory-trend')
  async getInventoryTrend(
    @Query('dealerId') dealerId: number,
    @Query('days') days = 30
  ) {
    const endDate = new Date();
    const startDate = subDays(endDate, days - 1);

    const trendData = await this.dealerTrendDataRepository.find({
      where: {
        dealerId,
        dataType: 'inventory',
        dataDate: `>= ${format(startDate, 'yyyy-MM-dd')}`,
      },
      order: { dataDate: 'ASC' },
    });

    const chartData = trendData.map(item => ({
      date: item.dataDate,
      inventory: item.inventoryCount,
      inbound: item.inboundCount,
      outbound: item.outboundCount,
      sales: item.salesCount,
    }));

    return this.ok(chartData);
  }

  /**
   * 获取产品分类分布图表
   */
  @Get('/category-distribution')
  async getCategoryDistribution(@Query('dealerId') dealerId: number) {
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    const latestReport = await this.dealerDailyReportRepository.findOne({
      where: { dealerId, reportDate: yesterday },
      order: { createTime: 'DESC' },
    });

    const categoryStats = latestReport?.categoryStats || [];

    return this.ok(
      categoryStats.map(item => ({
        name: item.categoryName,
        value: item.count,
        percentage: item.percentage,
      }))
    );
  }

  /**
   * 获取产品销售分析数据
   */
  @Get('/product-sales-analysis')
  async getProductSalesAnalysis(
    @Query('dealerId') dealerId: number,
    @Query('reportDate') reportDate?: string
  ) {
    const date = reportDate || format(subDays(new Date(), 1), 'yyyy-MM-dd');

    // 获取畅销产品
    const hotProducts = await this.productSalesAnalysisRepository.find({
      where: { dealerId, reportDate: date, salesStatus: 'hot' },
      order: { salesRank: 'ASC' },
      take: 10,
    });

    // 获取滞销产品
    const slowProducts = await this.productSalesAnalysisRepository.find({
      where: { dealerId, reportDate: date, salesStatus: 'slow' },
      order: { salesRank: 'DESC' },
      take: 10,
    });

    return this.ok({
      hotProducts: hotProducts.map(item => ({
        productId: item.productId,
        productName: item.productName,
        category: item.productCategory,
        sales: item.monthSales,
        revenue: item.monthRevenue,
        rank: item.salesRank,
        trend: item.salesTrend,
      })),
      slowProducts: slowProducts.map(item => ({
        productId: item.productId,
        productName: item.productName,
        category: item.productCategory,
        sales: item.monthSales,
        stock: item.currentStock,
        noSaleDays: Math.floor(
          (new Date().getTime() - new Date(date).getTime()) /
            (1000 * 60 * 60 * 24)
        ),
        suggestion: item.suggestion,
      })),
    });
  }

  /**
   * 获取转运监控数据
   */
  @Get('/transfer-monitoring')
  async getTransferMonitoring(@Query('dealerId') dealerId: number) {
    // 这里应该查询实际的转运订单数据
    // 暂时返回模拟数据
    const transfers = [
      {
        id: 1,
        orderNo: 'TF202401001',
        origin: '总仓',
        destination: '分仓A',
        productName: '产品A',
        quantity: 100,
        status: 'in_transit',
        progress: 65,
        estimatedArrival: '2024-01-15 14:30',
        actualDeparture: '2024-01-13 09:00',
      },
      {
        id: 2,
        orderNo: 'TF202401002',
        origin: '分仓B',
        destination: '门店1',
        productName: '产品B',
        quantity: 50,
        status: 'delivered',
        progress: 100,
        estimatedArrival: '2024-01-14 16:00',
        actualArrival: '2024-01-14 15:45',
      },
    ];

    return this.ok(transfers);
  }

  /**
   * 获取库存预警面板数据
   */
  @Get('/inventory-alerts')
  async getInventoryAlerts(
    @Query('dealerId') dealerId: number,
    @Query('level') level?: string,
    @Query('type') type?: string
  ) {
    const where: any = { dealerId, status: 'pending' };

    if (level) where.alertLevel = level;
    if (type) where.alertType = type;

    const alerts = await this.inventoryAlertRepository.find({
      where,
      order: { priorityScore: 'DESC', createTime: 'DESC' },
      take: 50,
    });

    // 统计不同级别的预警数量
    const levelCounts = await this.inventoryAlertRepository
      .createQueryBuilder('alert')
      .select('alert.alertLevel', 'level')
      .addSelect('COUNT(*)', 'count')
      .where('alert.dealerId = :dealerId AND alert.status = :status', {
        dealerId,
        status: 'pending',
      })
      .groupBy('alert.alertLevel')
      .getRawMany();

    // 统计不同类型的预警数量
    const typeCounts = await this.inventoryAlertRepository
      .createQueryBuilder('alert')
      .select('alert.alertType', 'type')
      .addSelect('COUNT(*)', 'count')
      .where('alert.dealerId = :dealerId AND alert.status = :status', {
        dealerId,
        status: 'pending',
      })
      .groupBy('alert.alertType')
      .getRawMany();

    return this.ok({
      alerts: alerts.map(alert => ({
        id: alert.id,
        title: alert.alertTitle,
        description: alert.alertDescription,
        level: alert.alertLevel,
        type: alert.alertType,
        productName: alert.productName,
        category: alert.productCategory,
        currentStock: alert.currentStock,
        safeStock: alert.safeStock,
        priorityScore: alert.priorityScore,
        suggestedAction: alert.suggestedAction,
        suggestionDetail: alert.suggestionDetail,
        createTime: alert.createTime,
      })),
      summary: {
        levelCounts: levelCounts.reduce((acc, item) => {
          acc[item.level] = parseInt(item.count);
          return acc;
        }, {}),
        typeCounts: typeCounts.reduce((acc, item) => {
          acc[item.type] = parseInt(item.count);
          return acc;
        }, {}),
      },
    });
  }

  /**
   * 处理预警
   */
  @Get('/handle-alert')
  async handleAlert(
    @Query('alertId') alertId: number,
    @Query('action') action: string,
    @Query('remark') remark?: string
  ) {
    const alert = await this.inventoryAlertRepository.findOne({
      where: { id: alertId },
    });

    if (!alert) {
      return this.fail('预警不存在');
    }

    alert.status = action === 'resolve' ? 'resolved' : 'ignored';
    alert.handledAt = new Date();
    alert.handlingRemark = remark || '';
    // 这里应该设置实际的处理人信息
    alert.handlerId = 1;
    alert.handlerName = '管理员';

    await this.inventoryAlertRepository.save(alert);

    return this.ok('处理成功');
  }
}
