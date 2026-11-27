import {
  Provide,
  Controller,
  Get,
  Inject,
  Query,
  Body,
  Post,
} from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { Between, Repository } from 'typeorm';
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
import { DealerDataCalculationService } from '../../service';
import { InventoryStockEntity } from '../../../inventory/entity/stock';
import { InventoryAdjustEntity } from '../../../inventory/entity/adjust';
import { ProductProductEntity } from '../../../product/entity';
import { InventoryTransferEntity } from '../../../inventory/entity/transfer';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';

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

  @InjectEntityModel(InventoryStockEntity)
  inventoryStockEntity: Repository<InventoryStockEntity>;

  @Inject()
  dealerDataCalculationService: DealerDataCalculationService;

  @InjectEntityModel(InventoryAdjustEntity)
  inventoryAdjustEntity: Repository<InventoryAdjustEntity>;

  @InjectEntityModel(InventoryTransferEntity)
  inventoryTransferEntity: Repository<InventoryTransferEntity>;

  @InjectEntityModel(ProductProductEntity)
  productEntity: Repository<ProductProductEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  /**
   * 获取经销商概览数据
   * 实时查询库存数据（带 60s 缓存），趋势从日报表获取
   */
  @Get('/overview')
  async getDealerOverview(@Query('dealerId') dealerId: number) {
    const today = format(new Date(), 'yyyy-MM-dd');
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

    // 实时查询库存指标（带缓存）
    const realtime = await this.dealerDataCalculationService.getOverviewMetrics(dealerId);

    // 获取趋势数据（从前一天日报对比）
    const lastReport = await this.dealerDailyReportRepository.findOne({
      where: { dealerId, reportDate: yesterday },
      order: { createTime: 'DESC' },
    });

    // 获取热销和畅销产品数据
    const highStockProducts = await this.getHighStockProducts(dealerId);
    const lowStockProducts = await this.getLowStockProducts(dealerId);

    return this.ok({
      totalSku: realtime.totalSku,
      totalInventory: realtime.totalInventory,
      totalInventoryValue: realtime.totalInventoryValue,

      trends: {
        skuGrowth: lastReport?.skuGrowthRate || 0,
        inventoryChange: lastReport?.inventoryChangeRate || 0,
        valueChange: lastReport?.inventoryValueChangeRate
          ? Number(lastReport.inventoryValueChangeRate)
          : 0,
      },
      highStockProducts,
      lowStockProducts,
      reportDate: today,
      generatedAt: new Date().toISOString(),
    });
  }

  // 获取热销产品数据
  private async getHighStockProducts(dealerId: number) {
    try {
      // 这里应该是实际从数据库查询的逻辑
      // 从库存表里拿到当前库存最高的前3个产品
      const highStockProducts = await this.inventoryStockEntity.find({
        where: { dealerId },
        order: { currentStockQuantity: 'DESC' },
        take: 5,
      });
      return highStockProducts.map(item => ({
        productId: item.productId,
        productName: item.productName,
        currentStock: item.currentStockQuantity,
      }));
      // 示例仅返回模拟数据
      // return [
      //   { name: '雅诗兰黛小棕瓶精华', inventory: 2900 },
      //   { name: 'SK-II神仙水', inventory: 1700 },
      //   { name: '兰蔻小黑瓶精华', inventory: 3200 },
      // ];
    } catch (error) {
      console.error('获取热销产品数据失败', error);
      return [];
    }
  }

  // 获取库存最低产品数据
  private async getLowStockProducts(dealerId: number) {
    try {
      // 这里应该是实际从数据库查询的逻辑
      // 从库存表里拿到当前库存最低的前3个产品
      const lowStockProducts = await this.inventoryStockEntity.find({
        where: { dealerId },
        order: { currentStockQuantity: 'ASC' },
        take: 5,
      });
      return lowStockProducts.map(item => ({
        productId: item.productId,
        productName: item.productName,
        currentStock: item.currentStockQuantity,
      }));
      // 示例仅返回模拟数据
      // return [
      //   { name: '迪奥烈艳蓝金唇膏', inventory: 8 },
      //   { name: '阿玛尼红管唇釉', inventory: 12 },
      //   { name: '娇兰帝皇蜂姿眼霜', inventory: 15 },
      // ];
    } catch (error) {
      console.error('获取库存最低产品数据失败', error);
      return [];
    }
  }

  /**
   * 获取进出库流水统计
   */
  @Get('/flowstatistics')
  async getFlowStatistics(
    @Query('dealerId') dealerId: number,
    @Query('month') month?: string
  ) {
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');
    // 获取月度统计
    // 如果提供了特定月份参数，则按指定月份查询，否则默认查询最近30天
    let monthStart: string;
    let monthEnd: string;

    if (month) {
      // 按指定月份查询，格式为 YYYY-MM
      const [year, monthNum] = month.split('-').map(Number);
      const startDate = new Date(year, monthNum - 1, 1); // 月份从0开始，所以要减1
      const endDate = new Date(year, monthNum, 0); // 获取月份最后一天
      monthStart = format(startDate, 'yyyy-MM-dd');
      monthEnd = format(endDate, 'yyyy-MM-dd');
    } else {
      // 默认查询最近30天
      monthStart = format(subDays(new Date(), 30), 'yyyy-MM-dd');
      monthEnd = yesterday;
    }

    const monthlyStats = await this.dealerDailyReportRepository
      .createQueryBuilder('report')
      .select('report.dealerId', 'dealerId')
      .addSelect('SUM(report.dailyInbound)', 'monthlyInbound')
      .addSelect('SUM(report.dailyOutbound)', 'monthlyOutbound')
      .where('report.dealerId = :dealerId', { dealerId })
      .andWhere('report.reportDate >= :monthStart', { monthStart })
      .andWhere('report.reportDate <= :monthEnd', { monthEnd })
      .groupBy('report.dealerId')
      .getRawOne();

    const topInboundProducts = await this.getMostInBoundProduct(
      dealerId,
      monthStart,
      monthEnd
    );
    const topOutboundProducts = await this.getMostOutBoundProduct(
      dealerId,
      monthStart,
      monthEnd
    );

    return {
      monthlyInbound: monthlyStats ? Number(monthlyStats.monthlyInbound) : 0,
      monthlyOutbound: monthlyStats ? Number(monthlyStats.monthlyOutbound) : 0,
      topInboundProducts: topInboundProducts || [],
      topOutboundProducts: topOutboundProducts || [],
    };
  }
  /**
   * 获取最受欢迎的入仓产品
   */
  private async getMostInBoundProduct(
    dealerId: number,
    startDate?: string,
    endDate?: string
  ) {
    return await this.inventoryAdjustEntity
      .createQueryBuilder('adjust')
      .leftJoinAndSelect(
        ProductProductEntity,
        'product',
        'adjust.productId=product.id'
      )
      .select('adjust.productId', 'productId')
      .addSelect('product.name', 'productName')
      .addSelect('SUM(adjust.adjustQuantity)', 'quantity')
      .where('adjust.dealerId = :dealerId', { dealerId })
      .andWhere('adjust.adjustType = :adjustType', { adjustType: 1 })
      .andWhere('adjust.createTime >= :startDate', { startDate })
      .andWhere('adjust.createTime <= :endDate', { endDate })
      .groupBy('adjust.productId')
      .orderBy('quantity', 'DESC')
      .getRawMany();
  }

  /**
   * 获取最受欢迎的出仓产品
   */
  private async getMostOutBoundProduct(
    dealerId: number,
    startDate?: string,
    endDate?: string
  ) {
    return await this.inventoryAdjustEntity
      .createQueryBuilder('adjust')
      .leftJoinAndSelect(
        ProductProductEntity,
        'product',
        'adjust.productId=product.id'
      )
      .select('adjust.productId', 'productId')
      .addSelect('product.name', 'productName')
      .addSelect('SUM(adjust.adjustQuantity)', 'quantity')
      .where('adjust.dealerId = :dealerId', { dealerId })
      .andWhere('adjust.adjustType = :adjustType', { adjustType: 2 })
      .andWhere('adjust.createTime >= :startDate', { startDate })
      .andWhere('adjust.createTime <= :endDate', { endDate })
      .groupBy('adjust.productId')
      .orderBy('quantity', 'DESC')
      .getRawMany();
  }

  /**
   * 获取转运状态数据
   */
  @Get('/transferData')
  async getTransferData(@Query('dealerId') dealerId: number) {
    // 流入中：流入到本经销商、尚未确认收货的转运单（按发货时间升序，最早的最急）
    const transferInData = await this.inventoryTransferEntity.find({
      where: { toDealerId: dealerId, status: 0 },
      order: {
        transferStartTime: 'ASC',
      },
    });

    // 流出中：从本经销商发出、对方尚未确认收货的转运单
    const transferOutData = await this.inventoryTransferEntity.find({
      where: { fromDealerId: dealerId, status: 0 },
    });

    // 平均流转时长：从发货到现在经过的天数求平均（空列表返回 0，避免 NaN）
    const avgTransitDays = (list: InventoryTransferEntity[]) => {
      if (list.length === 0) {
        return 0;
      }
      const now = Date.now();
      const totalDays = list.reduce(
        (sum, t) =>
          sum + (now - new Date(t.transferStartTime).getTime()) / 86400000,
        0
      );
      return totalDays / list.length;
    };

    return this.ok({
      transferInCount: transferInData.length,
      avgTransitInTime: avgTransitDays(transferInData),
      transferOutCount: transferOutData.length,
      avgTransitOutTime: avgTransitDays(transferOutData),
      // 待收货明细 = 流入中的单（目的地为本经销商、等其确认收货）
      pendingTransfers: transferInData.map(transfer => ({
        transferOrderNumber: transfer.transferOrderNumber,
        fromDealerName: transfer.fromDealerName,
        transferStartTime: transfer.transferStartTime,
        type: transfer.type,
        status: transfer.status,
      })),
    });
  }

  /**
   * 获取库存趋势图表数据
   * 优先读取预计算的经销商日报表；若日报表无数据（例如定时任务尚未生成），
   * 则实时从库存调整记录中按天聚合。
   * 无论哪种来源，最终都会按所选天数补全为连续的日期序列，保证坐标轴随
   * 近7天/近30天/近90天正确切换（缺失日期进出库记为 0，库存量沿用上一个已知值）。
   */
  @Get('/inventoryTrend')
  async getInventoryTrend(
    @Query('dealerId') dealerId: number,
    @Query('days') days = 30
  ) {
    const endDate = new Date();
    const startDate = subDays(endDate, days - 1);
    const startStr = format(startDate, 'yyyy-MM-dd');
    const endStr = format(endDate, 'yyyy-MM-dd');

    // 1. 读取区间内的日报（可能只有部分日期有记录）
    const reports = await this.dealerDailyReportRepository.find({
      where: { dealerId, reportDate: Between(startStr, endStr) },
      order: { reportDate: 'ASC' },
    });

    const points = new Map<
      string,
      { inventory: number; inbound: number; outbound: number }
    >();
    for (const r of reports) {
      points.set(r.reportDate, {
        inventory: Number(r.totalInventory) || 0,
        inbound: Number(r.dailyInbound) || 0,
        outbound: Number(r.dailyOutbound) || 0,
      });
    }

    // 2. 日报表完全没有数据 → 回退到库存调整记录实时聚合
    if (points.size === 0) {
      const adjustPoints = await this.aggregateAdjustByDay(
        dealerId,
        startDate,
        endDate
      );
      for (const [k, v] of adjustPoints) points.set(k, v);
    }

    // 3. 完全没有任何数据 → 返回空，前端显示"暂无数据"
    if (points.size === 0) {
      return this.ok([]);
    }

    // 4. 按选中区间补全连续日期序列
    return this.ok(this.buildContinuousSeries(points, startDate, endDate));
  }

  /**
   * 按天聚合库存调整记录的入库(adjustType=1)/出库(adjustType=2)数量
   * 库存量取当前库存总量作为基线（历史快照不可还原）
   */
  private async aggregateAdjustByDay(
    dealerId: number,
    startDate: Date,
    endDate: Date
  ): Promise<Map<string, { inventory: number; inbound: number; outbound: number }>> {
    const rows = await this.inventoryAdjustEntity
      .createQueryBuilder('adjust')
      .select('DATE(adjust.createTime)', 'date')
      .addSelect(
        "SUM(CASE WHEN adjust.adjustType = 1 THEN adjust.adjustQuantity ELSE 0 END)",
        'inbound'
      )
      .addSelect(
        "SUM(CASE WHEN adjust.adjustType = 2 THEN adjust.adjustQuantity ELSE 0 END)",
        'outbound'
      )
      .where('adjust.dealerId = :dealerId', { dealerId })
      .andWhere('adjust.createTime >= :startDate', { startDate })
      .andWhere('adjust.createTime <= :endDate', { endDate })
      .groupBy('DATE(adjust.createTime)')
      .orderBy('date', 'ASC')
      .getRawMany();

    const stockTotal = await this.inventoryStockEntity
      .createQueryBuilder('stock')
      .select('SUM(stock.currentStockQuantity)', 'total')
      .where('stock.dealerId = :dealerId', { dealerId })
      .andWhere('stock.currentStockQuantity > 0')
      .getRawOne();
    const totalInventory = Number(stockTotal?.total || 0);

    const map = new Map<
      string,
      { inventory: number; inbound: number; outbound: number }
    >();
    for (const row of rows || []) {
      map.set(format(new Date(row.date), 'yyyy-MM-dd'), {
        inventory: totalInventory,
        inbound: Number(row.inbound) || 0,
        outbound: Number(row.outbound) || 0,
      });
    }
    return map;
  }

  /**
   * 将稀疏的数据点补全为 [startDate, endDate] 的连续日期序列
   * 缺失日期：进出库记为 0，库存量沿用上一个已知值（向前/向后填充）
   */
  private buildContinuousSeries(
    points: Map<string, { inventory: number; inbound: number; outbound: number }>,
    startDate: Date,
    endDate: Date
  ) {
    const sortedDates = [...points.keys()].sort();
    // 区间起始之前没有数据时，用最早一个已知库存量向回填充
    let carryInventory = points.get(sortedDates[0])?.inventory ?? 0;

    const result: any[] = [];
    const cursor = new Date(startDate);
    while (cursor <= endDate) {
      const key = format(cursor, 'yyyy-MM-dd');
      const p = points.get(key);
      if (p) {
        carryInventory = p.inventory;
        result.push({
          date: key,
          inventory: p.inventory,
          inbound: p.inbound,
          outbound: p.outbound,
          sales: 0,
        });
      } else {
        result.push({
          date: key,
          inventory: carryInventory,
          inbound: 0,
          outbound: 0,
          sales: 0,
        });
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    return result;
  }

  /**
   * 获取产品分类暂时按照产品统计分布图表
   */
  @Get('/categoryDistribution')
  async getCategoryDistribution(@Query('dealerId') dealerId: number) {
    const productData = await this.inventoryStockEntity
      .createQueryBuilder('stock')
      .select('stock.productName', 'productName')
      .addSelect('stock.currentStockQuantity', 'currentStockQuantity')
      .where('stock.dealerId = :dealerId', { dealerId })
      .orderBy('stock.currentStockQuantity', 'DESC')
      .getRawMany();

    if (productData.length === 0) {
      return this.ok([]);
    }
    // 先计算百分比
    const totalQuantity = productData.reduce(
      (sum, item) => sum + item.currentStockQuantity,
      0
    );
    productData.forEach(item => {
      item.currentStockRatio =
        (item.currentStockQuantity / totalQuantity) * 100;
    });

    // 按前端需求处理：只显示前三名，其余归为"其他"
    const sortedData = productData.sort(
      (a, b) => b.currentStockQuantity - a.currentStockQuantity
    );
    const topThree = sortedData.slice(0, 3);
    const others = sortedData.slice(3);

    const result = topThree.map(item => ({
      name: item.productName,
      value: item.currentStockQuantity,
      percentage: item.currentStockRatio,
      trend: 0, // 需要计算趋势
    }));

    // 合并其他分类
    if (others.length > 0) {
      const othersTotal = others.reduce(
        (sum, item) => sum + item.currentStockQuantity,
        0
      );
      const othersRatio = others.reduce(
        (sum, item) => sum + item.currentStockRatio,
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

  /**
   * 生成/补生成经销商日报数据
   * 不传 dealerId 则处理所有非门店经销商（与定时任务同口径）；
   * 不传 reportDate 则默认昨天；
   * 已有日报会先删后建（幂等），可安全重复调用；
   * 多天回补需按日期升序逐天调用（后一天的趋势对比依赖前一天记录）
   */
  @Post('/generateDailyReport')
  async generateDealerDailyReport(
    @Body() body: { dealerId?: number; reportDate?: string }
  ) {
    const reportDate =
      body.reportDate || format(subDays(new Date(), 1), 'yyyy-MM-dd');

    let dealerIds: number[];
    if (body.dealerId) {
      dealerIds = [body.dealerId];
    } else {
      const dealers = await this.dealerDealerEntity
        .createQueryBuilder('dealer')
        .select('dealer.id', 'id')
        .where('dealer.isStore = :isStore', { isStore: false })
        .getRawMany();
      dealerIds = dealers.map(item => item.id);
    }

    const results = [];
    for (const dealerId of dealerIds) {
      try {
        await this.dealerDataCalculationService.generateDealerDailyReport(
          dealerId,
          reportDate
        );
        results.push({ dealerId, success: true });
      } catch (error) {
        results.push({
          dealerId,
          success: false,
          message: error?.message || String(error),
        });
      }
    }

    const failed = results.filter(item => !item.success);
    if (failed.length > 0) {
      return this.fail(`部分经销商日报生成失败: ${JSON.stringify(failed)}`);
    }
    return this.ok(`日报生成成功，共处理 ${dealerIds.length} 个经销商`);
  }
}
