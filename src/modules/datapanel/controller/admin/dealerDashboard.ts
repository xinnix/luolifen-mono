import { Provide, Controller, Get, Inject, Query } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { Repository } from 'typeorm';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { DatapanelDealerDailyReportEntity } from '../../entity/dealerDailyReport';
import { DatapanelDealerTrendDataEntity } from '../../entity/dealerTrendData';
import { DatapanelProductSalesAnalysisEntity } from '../../entity/productSalesAnalysis';
import { DatapanelInventoryAlertEntity } from '../../entity/inventoryAlert';
import { DatapanelInventoryExtremesEntity } from '../../entity/inventoryExtremes';
import { DatapanelTransferStatusEntity } from '../../entity/transferStatus';
import { DatapanelFlowStatisticsEntity } from '../../entity/flowStatistics';
import { DatapanelCategoryDistributionEntity } from '../../entity/categoryDistribution';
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

  @InjectEntityModel(DatapanelInventoryExtremesEntity)
  inventoryExtremesRepository: Repository<DatapanelInventoryExtremesEntity>;

  @InjectEntityModel(DatapanelTransferStatusEntity)
  transferStatusRepository: Repository<DatapanelTransferStatusEntity>;

  @InjectEntityModel(DatapanelFlowStatisticsEntity)
  flowStatisticsRepository: Repository<DatapanelFlowStatisticsEntity>;

  @InjectEntityModel(DatapanelCategoryDistributionEntity)
  categoryDistributionRepository: Repository<DatapanelCategoryDistributionEntity>;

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
      // 模拟数据
      return this.ok({
        totalSku: 1280,
        totalInventory: 15680,
        totalInventoryValue: 3250000,
        stockDistribution: { normal: 1159, low: 118, out: 3 },
        trends: {
          skuGrowth: 8.5,
          inventoryChange: 15.8,
          valueChange: 12.6,
        },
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

    // 获取当日进出库统计
    const [inboundStats, outboundStats] = await Promise.all([
      this.flowStatisticsRepository.findOne({
        where: { dealerId, dataDate: yesterday, flowType: 'inbound' },
        order: { createTime: 'DESC' },
      }),
      this.flowStatisticsRepository.findOne({
        where: { dealerId, dataDate: yesterday, flowType: 'outbound' },
        order: { createTime: 'DESC' },
      }),
    ]);

    // 获取月度统计（最近30天）
    const monthStart = format(subDays(new Date(), 30), 'yyyy-MM-dd');
    const monthlyStats = await this.flowStatisticsRepository
      .createQueryBuilder('flow')
      .select('flow.flowType', 'flowType')
      .addSelect('SUM(flow.totalQuantity)', 'totalQuantity')
      .addSelect('SUM(flow.totalAmount)', 'totalAmount')
      .addSelect('COUNT(flow.totalOrders)', 'totalOrders')
      .where('flow.dealerId = :dealerId', { dealerId })
      .andWhere('flow.dataDate >= :monthStart', { monthStart })
      .groupBy('flow.flowType')
      .getRawMany();

    if (!inboundStats && !outboundStats) {
      // 模拟数据
      return this.ok({
        dailyInbound: 189,
        dailyOutbound: 167,
        monthlyInbound: 5420,
        monthlyOutbound: 4890,
        inboundRatio: 55.2,
        outboundRatio: 44.8,
        trends: {
          inboundGrowth: 12.8,
          outboundGrowth: 9.6,
        },
        hourlyDistribution: [],
        categoryBreakdown: [],
      });
    }

    const dailyInbound = inboundStats?.totalQuantity || 0;
    const dailyOutbound = outboundStats?.totalQuantity || 0;
    const monthlyInbound =
      monthlyStats.find(s => s.flowType === 'inbound')?.totalQuantity || 0;
    const monthlyOutbound =
      monthlyStats.find(s => s.flowType === 'outbound')?.totalQuantity || 0;
    const totalDaily = dailyInbound + dailyOutbound;

    return this.ok({
      dailyInbound,
      dailyOutbound,
      monthlyInbound,
      monthlyOutbound,
      inboundRatio: totalDaily > 0 ? (dailyInbound / totalDaily) * 100 : 0,
      outboundRatio: totalDaily > 0 ? (dailyOutbound / totalDaily) * 100 : 0,
      hourlyDistribution: inboundStats?.hourlyDistribution || [],
      categoryBreakdown: [
        ...(inboundStats?.categoryStats || []),
        ...(outboundStats?.categoryStats || []),
      ],
      trends: {
        inboundGrowth: 0, // 需要计算同比增长
        outboundGrowth: 0, // 需要计算同比增长
      },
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
      // 模拟数据
      return this.ok({
        dailySales: 127,
        dailyRevenue: 186400,
        turnoverRate: 82.5,
        categoryBreakdown: [
          { category: '畅销', count: 68, percentage: 53.5 },
          { category: '正常', count: 41, percentage: 32.3 },
          { category: '滞销', count: 18, percentage: 14.2 },
        ],
        trends: {
          salesGrowth: 22.8,
          revenueGrowth: 28.3,
          turnoverChange: 5.7,
        },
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

    // 获取各状态的转运统计
    const statusStats = await this.transferStatusRepository
      .createQueryBuilder('transfer')
      .select('transfer.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .addSelect('AVG(transfer.transitHours)', 'avgTransitHours')
      .addSelect('SUM(transfer.transferValue)', 'totalValue')
      .where('transfer.dealerId = :dealerId', { dealerId })
      .andWhere('transfer.dataDate = :dataDate', { dataDate: yesterday })
      .groupBy('transfer.status')
      .getRawMany();

    // 获取待处理转运单列表
    const pendingTransfers = await this.transferStatusRepository.find({
      where: {
        dealerId,
        status: 'pending',
        dataDate: yesterday,
      },
      order: { priority: 'DESC', createdAt: 'ASC' },
      take: 10,
    });

    // 获取延迟转运统计
    const delayedCount = await this.transferStatusRepository.count({
      where: {
        dealerId,
        isDelayed: true,
        dataDate: yesterday,
      },
    });

    if (statusStats.length === 0) {
      // 模拟数据
      return this.ok({
        inTransit: 62,
        completed: 184,
        pending: 31,
        arrived: 156,
        delayed: 12,
        avgTime: 2.8,
        pendingTransfers: [],
        trends: {
          completedGrowth: 18.7,
          timeImprovement: -0.6,
        },
      });
    }

    const getStatusCount = (status: string) =>
      parseInt(statusStats.find(s => s.status === status)?.count || '0');
    const avgTransitTime =
      statusStats.reduce(
        (sum, s) => sum + (parseFloat(s.avgTransitHours) || 0),
        0
      ) / statusStats.length;

    return this.ok({
      inTransit: getStatusCount('in_transit'),
      completed: getStatusCount('completed'),
      pending: getStatusCount('pending'),
      arrived: getStatusCount('arrived'),
      delayed: delayedCount,
      avgTime: Number((avgTransitTime / 24).toFixed(1)), // 转换为天数
      pendingTransfers: pendingTransfers.map(transfer => ({
        transferOrderId: transfer.transferOrderId,
        fromDealerName: transfer.fromDealerName,
        toDealerName: transfer.toDealerName,
        productQuantity: transfer.productQuantity,
        transferValue: transfer.transferValue,
        priority: transfer.priority,
        estimatedArrival: transfer.estimatedArrival,
      })),
      trends: {
        completedGrowth: 0, // 需要计算同比增长
        timeImprovement: 0, // 需要计算时效改善
      },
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

    // 如果没有真实数据，返回模拟数据
    if (trendData.length === 0) {
      const mockData = [];
      for (let i = days - 1; i >= 0; i--) {
        const date = subDays(endDate, i);
        const dayOfWeek = date.getDay();
        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
        const weekendFactor = isWeekend ? 0.7 : 1.0;

        mockData.push({
          date: format(date, 'yyyy-MM-dd'),
          inventory: Math.floor(
            14000 + Math.sin(i * 0.1) * 1500 + Math.random() * 800
          ),
          inbound: Math.floor(
            (120 + Math.sin(i * 0.15) * 40 + Math.random() * 60) * weekendFactor
          ),
          outbound: Math.floor(
            (100 + Math.sin(i * 0.12) * 35 + Math.random() * 50) * weekendFactor
          ),
          sales: Math.floor(
            (80 + Math.sin(i * 0.18) * 25 + Math.random() * 40) * weekendFactor
          ),
        });
      }
      return this.ok(mockData);
    }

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

    // 获取分类分布数据，按库存数量排序
    const categoryData = await this.categoryDistributionRepository.find({
      where: { dealerId, dataDate: yesterday, status: 'active' },
      order: { stockQuantity: 'DESC' },
    });

    if (categoryData.length === 0) {
      // 模拟数据
      return this.ok([
        { name: '智能手机', value: 4280, percentage: 27.3, trend: 18.5 },
        { name: '笔记本电脑', value: 3650, percentage: 23.3, trend: 8.2 },
        { name: '音频设备', value: 2980, percentage: 19.0, trend: 12.4 },
        { name: '其他', value: 5290, percentage: 30.4, trend: 5.2 },
      ]);
    }

    // 按前端需求处理：只显示前三名，其余归为"其他"
    const sortedData = categoryData.sort(
      (a, b) => b.stockQuantity - a.stockQuantity
    );
    const topThree = sortedData.slice(0, 3);
    const others = sortedData.slice(3);

    const result = topThree.map(item => ({
      name: item.categoryName,
      value: item.stockQuantity,
      percentage: item.stockRatio,
      trend: 0, // 需要计算趋势
    }));

    // 合并其他分类
    if (others.length > 0) {
      const othersTotal = others.reduce(
        (sum, item) => sum + item.stockQuantity,
        0
      );
      const othersRatio = others.reduce(
        (sum, item) => sum + item.stockRatio,
        0
      );

      result.push({
        name: '其他',
        value: othersTotal,
        percentage: othersRatio,
        trend: 0, // 需要计算趋势
      });
    }

    return this.ok(result);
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
   * 获取库存极值产品（最高和最低库存的产品）
   */
  @Get('/inventory-extremes')
  async getInventoryExtremes(
    @Query('dealerId') dealerId: number,
    @Query('topCount') topCount = 5,
    @Query('bottomCount') bottomCount = 5
  ) {
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    // 获取最高库存产品
    const highestInventoryProducts =
      await this.inventoryExtremesRepository.find({
        where: {
          dealerId,
          dataDate: yesterday,
          extremeType: 'highest',
          status: 'active',
        },
        order: { currentStock: 'DESC' },
        take: topCount,
      });

    // 获取最低库存产品
    const lowestInventoryProducts = await this.inventoryExtremesRepository.find(
      {
        where: {
          dealerId,
          dataDate: yesterday,
          extremeType: 'lowest',
          status: 'active',
        },
        order: { currentStock: 'ASC' },
        take: bottomCount,
      }
    );

    if (
      highestInventoryProducts.length === 0 &&
      lowestInventoryProducts.length === 0
    ) {
      // 模拟数据，实际应该从产品库存表中查询
      const mockHighestInventoryProducts = [
        {
          productId: 1,
          productName: 'iPhone 15 Pro Max 1TB',
          sku: 'IP15PM-1TB-TT',
          category: '智能手机',
          currentStock: 1580,
          stockValue: 2212000,
          unitPrice: 1400,
          safetyStock: 200,
          excessDays: 62,
          lastUpdated: '2024-01-15 10:30:00',
        },
        {
          productId: 2,
          productName: 'Samsung Galaxy S24 Ultra',
          sku: 'SGS24U-512-BK',
          category: '智能手机',
          currentStock: 1240,
          stockValue: 1116000,
          unitPrice: 900,
          safetyStock: 180,
          excessDays: 48,
          lastUpdated: '2024-01-15 09:15:00',
        },
        {
          productId: 3,
          productName: 'MacBook Pro 16" M3 Max',
          sku: 'MBP16-2TB-SB',
          category: '笔记本电脑',
          currentStock: 125,
          stockValue: 4375000,
          unitPrice: 35000,
          safetyStock: 25,
          excessDays: 75,
          lastUpdated: '2024-01-15 11:20:00',
        },
        {
          productId: 4,
          productName: 'Sony WH-1000XM5',
          sku: 'WH1000XM5-BK',
          category: '音频设备',
          currentStock: 680,
          stockValue: 2040000,
          unitPrice: 3000,
          safetyStock: 100,
          excessDays: 35,
          lastUpdated: '2024-01-15 08:45:00',
        },
        {
          productId: 5,
          productName: 'Dell XPS 13 Plus',
          sku: 'XPS13P-1TB-PL',
          category: '笔记本电脑',
          currentStock: 450,
          stockValue: 1350000,
          unitPrice: 3000,
          safetyStock: 80,
          excessDays: 42,
          lastUpdated: '2024-01-15 12:10:00',
        },
      ];

      const mockLowestInventoryProducts = [
        {
          productId: 101,
          productName: 'AirPods Pro 2 (USB-C)',
          sku: 'APP2-USBC-WH',
          category: '音频设备',
          currentStock: 8,
          stockValue: 15200,
          unitPrice: 1900,
          safetyStock: 60,
          shortfallDays: 2,
          lastUpdated: '2024-01-15 14:20:00',
        },
        {
          productId: 102,
          productName: 'iPad Pro 12.9" M2',
          sku: 'IPP129-1TB-SG',
          category: '平板电脑',
          currentStock: 6,
          stockValue: 95400,
          unitPrice: 15900,
          safetyStock: 40,
          shortfallDays: 4,
          lastUpdated: '2024-01-15 13:30:00',
        },
        {
          productId: 103,
          productName: 'Apple Watch Series 9',
          sku: 'AWS9-45-MN',
          category: '智能穿戴',
          currentStock: 3,
          stockValue: 11970,
          unitPrice: 3990,
          safetyStock: 35,
          shortfallDays: 6,
          lastUpdated: '2024-01-15 15:45:00',
        },
        {
          productId: 104,
          productName: 'Nintendo Switch OLED',
          sku: 'NSW-OLED-WH',
          category: '游戏设备',
          currentStock: 4,
          stockValue: 12000,
          unitPrice: 3000,
          safetyStock: 30,
          shortfallDays: 3,
          lastUpdated: '2024-01-15 16:10:00',
        },
        {
          productId: 105,
          productName: 'DJI Mini 4 Pro',
          sku: 'DJI-M4P-RC2',
          category: '无人机',
          currentStock: 2,
          stockValue: 15980,
          unitPrice: 7990,
          safetyStock: 20,
          shortfallDays: 8,
          lastUpdated: '2024-01-15 17:25:00',
        },
      ];

      return this.ok({
        highestInventory: mockHighestInventoryProducts.slice(0, topCount),
        lowestInventory: mockLowestInventoryProducts.slice(0, bottomCount),
        summary: {
          highestTotalValue: mockHighestInventoryProducts.reduce(
            (sum, item) => sum + item.stockValue,
            0
          ),
          lowestTotalValue: mockLowestInventoryProducts.reduce(
            (sum, item) => sum + item.stockValue,
            0
          ),
          highestTotalStock: mockHighestInventoryProducts.reduce(
            (sum, item) => sum + item.currentStock,
            0
          ),
          lowestTotalStock: mockLowestInventoryProducts.reduce(
            (sum, item) => sum + item.currentStock,
            0
          ),
        },
      });
    }

    // 使用真实数据
    const highestData = highestInventoryProducts.map(item => ({
      productId: item.productId,
      productName: item.productName,
      sku: item.sku,
      category: item.category,
      currentStock: item.currentStock,
      stockValue: Number(item.stockValue),
      unitPrice: Number(item.unitPrice),
      safetyStock: item.safetyStock,
      excessDays: item.excessDays,
      lastUpdated: item.lastUpdated,
    }));

    const lowestData = lowestInventoryProducts.map(item => ({
      productId: item.productId,
      productName: item.productName,
      sku: item.sku,
      category: item.category,
      currentStock: item.currentStock,
      stockValue: Number(item.stockValue),
      unitPrice: Number(item.unitPrice),
      safetyStock: item.safetyStock,
      shortfallDays: item.shortfallDays,
      lastUpdated: item.lastUpdated,
    }));

    return this.ok({
      highestInventory: highestData,
      lowestInventory: lowestData,
      summary: {
        highestTotalValue: highestData.reduce(
          (sum, item) => sum + item.stockValue,
          0
        ),
        lowestTotalValue: lowestData.reduce(
          (sum, item) => sum + item.stockValue,
          0
        ),
        highestTotalStock: highestData.reduce(
          (sum, item) => sum + item.currentStock,
          0
        ),
        lowestTotalStock: lowestData.reduce(
          (sum, item) => sum + item.currentStock,
          0
        ),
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
