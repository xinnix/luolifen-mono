import { Provide, Inject } from '@midwayjs/core';
import { CoolCache } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Between, In, LessThanOrEqual, Repository } from 'typeorm';
import { DatapanelDealerDailyReportEntity } from '../entity/dealerDailyReport';
import { DatapanelDealerTrendDataEntity } from '../entity/dealerTrendData';
import { DatapanelProductSalesAnalysisEntity } from '../entity/productSalesAnalysis';
import { DatapanelInventoryAlertEntity } from '../entity/inventoryAlert';
import { DatapanelInventoryExtremesEntity } from '../entity/inventoryExtremes';
import { DatapanelTransferStatusEntity } from '../entity/transferStatus';
import { DatapanelFlowStatisticsEntity } from '../entity/flowStatistics';
import { DatapanelCategoryDistributionEntity } from '../entity/categoryDistribution';
import { InventoryStockEntity } from '../../inventory/entity/stock';
import { ProductProductEntity } from '../../product/entity';
import { InventoryAdjustEntity } from '../../inventory/entity/adjust';
import dayjs = require('dayjs');
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { InventoryTransferEntity } from '../../inventory/entity/transfer';
import { InventoryTransferService } from '../../inventory/service/transfer';

@Provide()
export class DealerDataCalculationService {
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

  @InjectEntityModel(InventoryAdjustEntity)
  inventoryAdjustEntity: Repository<InventoryAdjustEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(InventoryTransferEntity)
  inventoryTransferEntity: Repository<InventoryTransferEntity>;

  @Inject()
  inventoryTransferService: InventoryTransferService;

  /**
   * 生成经销商日报数据
   */
  async generateDealerDailyReport(
    dealerId: number,
    reportDate: string
  ): Promise<DatapanelDealerDailyReportEntity> {
    const dealer = await this.getDealerInfo(dealerId);

    // 计算库存数据
    const inventoryData = await this.calculateInventoryMetrics(
      dealerId,
      reportDate
    );
    // 计算转运数据
    const transferData = await this.calculateTransferMetrics(
      dealerId,
      reportDate
    );
    // 计算趋势数据（对比前一天）
    const trendData = await this.calculateTrendData(
      dealerId,
      reportDate,
      inventoryData
    );

    // 幂等保护：同经销商同日期已有日报则先删除旧记录，
    // 避免补数重跑时产生重复行（表无 dealerId+reportDate 唯一键）
    await this.dealerDailyReportRepository.delete({ dealerId, reportDate });

    const dailyReport = new DatapanelDealerDailyReportEntity();
    dailyReport.dealerId = dealerId;
    dailyReport.dealerName = dealer?.name || '';
    dailyReport.reportDate = reportDate;

    // 库存相关
    Object.assign(dailyReport, inventoryData);

    // 转运相关
    Object.assign(dailyReport, transferData);

    // 趋势数据
    Object.assign(dailyReport, trendData);

    dailyReport.status = 'completed';
    dailyReport.generatedAt = new Date();

    return await this.dealerDailyReportRepository.save(dailyReport);
  }

  /**
   * 实时查询经销商概览指标（带 60 秒缓存）
   * 替代日报表作为概览数据源，提高数据时效性
   */
  @CoolCache(60000)
  async getOverviewMetrics(dealerId: number) {
    const inventoryStocks = await this.inventoryStockEntity
      .createQueryBuilder('stock')
      .leftJoinAndSelect(
        ProductProductEntity,
        'product',
        'stock.productId = product.id'
      )
      .select(['stock.*', 'product.price as price'])
      .where('stock.dealerId = :dealerId', { dealerId })
      .andWhere('stock.currentStockQuantity > :quantity', { quantity: 0 })
      .getRawMany();

    const totalInventory = inventoryStocks.reduce(
      (acc, stock) => acc + (Number(stock.currentStockQuantity) || 0),
      0
    );
    const totalInventoryValue = inventoryStocks.reduce(
      (acc, stock) =>
        acc +
        (Number(stock.currentStockQuantity) || 0) * (Number(stock.price) || 0),
      0
    );

    return {
      totalSku: inventoryStocks.length,
      totalInventory,
      totalInventoryValue,
    };
  }

  /**
   * 生成趋势数据
   */
  async generateDealerTrendData(
    dealerId: number,
    dataDate: string
  ): Promise<void> {
    const dataTypes = ['inventory', 'sales', 'transfer', 'flow'];

    for (const dataType of dataTypes) {
      const trendData = new DatapanelDealerTrendDataEntity();
      trendData.dealerId = dealerId;
      trendData.dataDate = dataDate;
      trendData.dataType = dataType;

      switch (dataType) {
        case 'inventory':
          Object.assign(
            trendData,
            await this.calculateInventoryTrend(dealerId, dataDate)
          );
          break;
        case 'transfer':
          Object.assign(
            trendData,
            await this.calculateTransferTrend(dealerId, dataDate)
          );
          break;
        case 'flow':
          Object.assign(
            trendData,
            await this.calculateFlowTrend(dealerId, dataDate)
          );
          break;
      }

      await this.dealerTrendDataRepository.save(trendData);
    }
  }

  // 私有方法：获取经销商信息
  private async getDealerInfo(dealerId: number) {
    // 这里应该调用经销商模块的服务来获取经销商信息
    return await this.dealerDealerEntity.findOne({
      where: { id: dealerId },
    });
  }

  // 私有方法：计算库存指标
  private async calculateInventoryMetrics(
    dealerId: number,
    reportDate: string
  ) {
    // 这里应该查询实际的库存数据
    // 从 inventoryStock 里查找 当前经销商有多少库存的产品且数量大于 0，并包含产品价格
    const inventoryStocks = await this.inventoryStockEntity
      .createQueryBuilder('stock')
      .leftJoinAndSelect(
        ProductProductEntity,
        'product',
        'stock.productId=product.id'
      )
      .select([
        'stock.*',
        'product.price as price', // 添加产品价格字段
      ])
      .where('stock.dealerId = :dealerId', { dealerId })
      .andWhere('stock.currentStockQuantity > :quantity', { quantity: 0 })
      .getRawMany();
    // 计算总库存数量
    const totalInventory = inventoryStocks.reduce(
      (acc, stock) => acc + (Number(stock.currentStockQuantity) || 0),
      0
    );
    // 计算总库存价值
    const totalInventoryValue = inventoryStocks.reduce(
      (acc, stock) => acc + (Number(stock.currentStockQuantity) || 0) * (Number(stock.price) || 0),
      0
    );

    //日入库出库可以从库存变化记录表中查找
    const dailyInbound = await this.inventoryAdjustEntity
      .createQueryBuilder('adjust')
      .select('SUM(adjust.adjustQuantity)', 'totalInbound')
      .where('adjust.dealerId = :dealerId', { dealerId })
      .andWhere('adjust.adjustType = :changeType', { changeType: 1 })
      .andWhere('adjust.createTime >= :reportDate', {
        reportDate: dayjs(reportDate).startOf('day').toISOString(),
      })
      .andWhere('adjust.createTime < :nextReportDate', {
        nextReportDate: dayjs(reportDate).endOf('day').toISOString(),
      })
      .getRawOne();

    const dailyOutbound = await this.inventoryAdjustEntity
      .createQueryBuilder('adjust')
      .select('SUM(adjust.adjustQuantity)', 'totalOutbound')
      .where('adjust.dealerId = :dealerId', { dealerId })
      .andWhere('adjust.adjustType = :changeType', { changeType: 2 })
      .andWhere('adjust.createTime >= :reportDate', {
        reportDate: dayjs(reportDate).startOf('day').toISOString(),
      })
      .andWhere('adjust.createTime < :nextReportDate', {
        nextReportDate: dayjs(reportDate).endOf('day').toISOString(),
      })
      .getRawOne();

    return {
      totalSku: inventoryStocks.length,
      totalInventory,
      totalInventoryValue: totalInventoryValue,
      dailyInbound: dailyInbound?.totalInbound || 0,
      dailyOutbound: dailyOutbound?.totalOutbound || 0,
    };
  }

  // 私有方法：计算转运指标
  private async calculateTransferMetrics(dealerId: number, reportDate: string) {
    // 辖区范围：区域经销商（level=1）展开为自身+下辖门店，其余级别等价于自身
    const scopeIds =
      await this.inventoryTransferService.expandDealerScopeForQuery(dealerId);

    // 出库中订单数：当日结束时（23:59:59）仍处于流转中的订单
    // 即：transferStartTime <= 当天结束，且在当天结束时 status 仍为 0（流转中）
    // 注：不含当天已完成/已撤销的（status != 0）
    const transferOutTransit = await this.inventoryTransferEntity.find({
      where: {
        fromDealerId: In(scopeIds),
        status: 0,
        transferStartTime: LessThanOrEqual(
          dayjs(reportDate).endOf('day').toDate()
        ),
      },
    });
    // 确认收货单数：当天完成确认的订单
    const transferCompleted = await this.inventoryTransferEntity.find({
      where: {
        fromDealerId: In(scopeIds),
        transferConfirmTime: Between(
          dayjs(reportDate).startOf('day').toDate(),
          dayjs(reportDate).endOf('day').toDate()
        ),
        status: 1,
      },
    });
    return {
      transferOutTransit: transferOutTransit?.length || 0,
      transferCompleted: transferCompleted?.length || 0,
    };
  }

  // 私有方法：计算产品分类统计
  private async calculateCategoryStats(dealerId: number, reportDate: string) {
    return [
      { categoryName: '电子产品', count: 45, percentage: 28.8 },
      { categoryName: '家居用品', count: 38, percentage: 24.4 },
      { categoryName: '服装配饰', count: 35, percentage: 22.4 },
      { categoryName: '食品饮料', count: 25, percentage: 16.0 },
      { categoryName: '其他', count: 13, percentage: 8.4 },
    ];
  }

  // 私有方法：计算趋势数据
  private async calculateTrendData(
    dealerId: number,
    reportDate: string,
    inventoryData: {
      totalSku: number;
      totalInventory: number;
      totalInventoryValue: number;
      dailyInbound: number;
      dailyOutbound: number;
    }
  ) {
    //对比前一天数据，先拿到前一天日报
    const lastDay = dayjs(reportDate).subtract(1, 'day').format('YYYY-MM-DD');
    const lastDayReport = await this.dealerDailyReportRepository.findOne({
      where: {
        dealerId,
        reportDate: lastDay,
      },
    });
    // 计算趋势数据（百分比增长率）
    const calcGrowthRate = (
      current: number,
      previous: number | undefined
    ): number => {
      if (!previous || previous === 0) {
        if (current > 0) return 100; // 从0到有，记为100%增长
        return 0; // 都没有，无变化
      }
      if (current === 0) return -100; // 从有到无，记为-100%
      return ((current - previous) / previous) * 100;
    };
    const skuGrowthRate = calcGrowthRate(
      inventoryData.totalSku,
      lastDayReport?.totalSku
    );
    const inventoryChangeRate = calcGrowthRate(
      inventoryData.totalInventory,
      lastDayReport?.totalInventory
    );
    const inventoryValueChangeRate = calcGrowthRate(
      inventoryData.totalInventoryValue,
      lastDayReport?.totalInventoryValue
    );
    return {
      skuGrowthRate,
      inventoryChangeRate,
      inventoryValueChangeRate,
    };
  }

  // 其他私有方法的实现...
  private async calculateInventoryTrend(dealerId: number, dataDate: string) {
    // 查询当前经销商当日的库存、入库、出库数据
    const inventoryStocks = await this.inventoryStockEntity
      .createQueryBuilder('stock')
      .select('SUM(stock.currentStockQuantity)', 'inventoryCount')
      .where('stock.dealerId = :dealerId', { dealerId })
      .andWhere('stock.currentStockQuantity > 0')
      .getRawOne();

    const inboundResult = await this.inventoryAdjustEntity
      .createQueryBuilder('adjust')
      .select('SUM(adjust.adjustQuantity)', 'inboundCount')
      .where('adjust.dealerId = :dealerId', { dealerId })
      .andWhere('adjust.adjustType = :adjustType', { adjustType: 1 })
      .andWhere('adjust.createTime >= :dataDate', {
        dataDate: dayjs(dataDate).startOf('day').toISOString(),
      })
      .andWhere('adjust.createTime < :nextDate', {
        nextDate: dayjs(dataDate).endOf('day').toISOString(),
      })
      .getRawOne();

    const outboundResult = await this.inventoryAdjustEntity
      .createQueryBuilder('adjust')
      .select('SUM(adjust.adjustQuantity)', 'outboundCount')
      .where('adjust.dealerId = :dealerId', { dealerId })
      .andWhere('adjust.adjustType = :adjustType', { adjustType: 2 })
      .andWhere('adjust.createTime >= :dataDate', {
        dataDate: dayjs(dataDate).startOf('day').toISOString(),
      })
      .andWhere('adjust.createTime < :nextDate', {
        nextDate: dayjs(dataDate).endOf('day').toISOString(),
      })
      .getRawOne();

    // 从日报表中获取当日的销售数据
    const dailyReport = await this.dealerDailyReportRepository.findOne({
      where: { dealerId, reportDate: dataDate },
    });

    return {
      inventoryCount: Number(inventoryStocks?.inventoryCount || 0),
      inboundCount: Number(inboundResult?.inboundCount || 0),
      outboundCount: Number(outboundResult?.outboundCount || 0),
      salesCount: dailyReport ? (dailyReport.dailyInbound + dailyReport.dailyOutbound) : 0,
    };
  }

  private async calculateTransferTrend(dealerId: number, dataDate: string) {
    return {
      transferInitiated: 12,
      transferCompleted: 8,
      avgTransferDuration: 60.5,
    };
  }

  private async calculateFlowTrend(dealerId: number, dataDate: string) {
    return {
      extraData: {
        flowSpeed: 2.3,
        flowEfficiency: 85.6,
        bottleneckPoints: ['warehouse_a', 'transport_hub'],
      },
    };
  }

  private generateSuggestionDesc(
    suggestion: string,
    analysis: DatapanelProductSalesAnalysisEntity
  ): string {
    const suggestions = {
      restock: `建议补货${Math.max(
        analysis.safeStock - analysis.currentStock,
        0
      )}件`,
      promote: '建议开展促销活动提升销量',
      clearance: '建议进行清仓处理',
      adjust_price: '建议调整价格策略',
      no_action: '当前状态良好，无需特别操作',
    };
    return suggestions[suggestion] || '请根据实际情况处理';
  }

  private async getProductStockData(dealerId: number, productId: number) {
    return {
      currentStock: 156,
      safeStock: 50,
      maxStock: 300,
      avgDailySales: 12,
      estimatedDays: 13,
    };
  }

  private async getProductSalesData(dealerId: number, productId: number) {
    return {
      last7DaysSales: 84,
      last30DaysSales: 360,
      lastSaleDate: new Date('2024-01-10'),
      noSaleDays: 1,
    };
  }

  private checkAlertConditions(stockData: any, salesData: any) {
    let needAlert = false;
    let alertType = '';
    let alertLevel = 'normal';
    let alertTitle = '';
    let alertDescription = '';

    // 检查缺货
    if (stockData.currentStock === 0) {
      needAlert = true;
      alertType = 'out_of_stock';
      alertLevel = 'urgent';
      alertTitle = '产品缺货预警';
      alertDescription = '该产品当前库存为0，需要紧急补货';
    }
    // 检查低库存
    else if (stockData.currentStock < stockData.safeStock) {
      needAlert = true;
      alertType = 'low_stock';
      alertLevel = 'high';
      alertTitle = '低库存预警';
      alertDescription = `当前库存${stockData.currentStock}件，低于安全库存${stockData.safeStock}件`;
    }
    // 检查滞销
    else if (salesData.noSaleDays > 7) {
      needAlert = true;
      alertType = 'slow_moving';
      alertLevel = 'normal';
      alertTitle = '滞销产品预警';
      alertDescription = `该产品已连续${salesData.noSaleDays}天无销售`;
    }
    // 检查积压
    else if (stockData.currentStock > stockData.maxStock) {
      needAlert = true;
      alertType = 'overstocked';
      alertLevel = 'normal';
      alertTitle = '库存积压预警';
      alertDescription = `当前库存${stockData.currentStock}件，超过最大库存${stockData.maxStock}件`;
    }

    return {
      needAlert,
      alertType,
      alertInfo: {
        alertTitle,
        alertDescription,
        alertLevel,
        alertType,
      },
      conditions: {
        stockThreshold: stockData.safeStock,
        salesThreshold: stockData.avgDailySales,
        daysThreshold: 7,
      },
    };
  }

  private calculatePriorityScore(stockData: any, salesData: any): number {
    let score = 50; // 基础分数

    // 库存因子 (0-30分)
    const stockRatio = stockData.currentStock / (stockData.safeStock || 1);
    if (stockRatio === 0) score += 30;
    else if (stockRatio < 0.5) score += 25;
    else if (stockRatio < 1) score += 15;
    else if (stockRatio > 3) score += 10;

    // 销售因子 (0-20分)
    if (salesData.noSaleDays > 30) score += 20;
    else if (salesData.noSaleDays > 14) score += 15;
    else if (salesData.noSaleDays > 7) score += 10;

    return Math.min(score, 100);
  }

  private calculatePriorityFactors(stockData: any, salesData: any) {
    return {
      stockRatio: stockData.currentStock / (stockData.safeStock || 1),
      salesVolume: salesData.last30DaysSales,
      profitMargin: 25.5,
      seasonality: 1.0,
    };
  }

  private generateSuggestion(
    stockData: any,
    salesData: any,
    alertType: string
  ) {
    const suggestions = {
      out_of_stock: {
        suggestedAction: 'purchase',
        suggestedQuantity: stockData.safeStock * 2,
        suggestedAmount: stockData.safeStock * 2 * 50, // 假设单价50
        suggestionDetail: '建议紧急采购补货，确保库存充足',
      },
      low_stock: {
        suggestedAction: 'transfer',
        suggestedQuantity: stockData.safeStock - stockData.currentStock,
        suggestedAmount: (stockData.safeStock - stockData.currentStock) * 50,
        suggestionDetail: '建议从其他仓库调拨或采购补货',
      },
      slow_moving: {
        suggestedAction: 'promote',
        suggestedQuantity: 0,
        suggestedAmount: 0,
        suggestionDetail: '建议开展促销活动或价格调整',
      },
      overstocked: {
        suggestedAction: 'clearance',
        suggestedQuantity: stockData.currentStock - stockData.maxStock,
        suggestedAmount: 0,
        suggestionDetail: '建议进行清仓处理或转移库存',
      },
    };

    return suggestions[alertType] || suggestions['out_of_stock'];
  }

  private async getDealerName(dealerId: number): Promise<string> {
    const dealer = await this.getDealerInfo(dealerId);
    return dealer?.name || `经销商${dealerId}`;
  }

  /**
   * 生成库存极值数据
   */
  async generateInventoryExtremes(
    dealerId: number,
    dataDate: string
  ): Promise<void> {
    // 模拟产品库存数据，实际应该查询产品库存表
    const mockProducts = [
      {
        id: 1,
        name: 'iPhone 15 Pro Max',
        sku: 'IP15PM-1TB-TT',
        category: '智能手机',
        currentStock: 1580,
        stockValue: 2212000,
        unitPrice: 1400,
        safetyStock: 200,
        avgDailySales: 25,
      },
      {
        id: 2,
        name: 'MacBook Pro 16"',
        sku: 'MBP16-2TB-SB',
        category: '笔记本电脑',
        currentStock: 125,
        stockValue: 4375000,
        unitPrice: 35000,
        safetyStock: 25,
        avgDailySales: 3,
      },
      {
        id: 3,
        name: 'AirPods Pro 2',
        sku: 'APP2-USBC-WH',
        category: '音频设备',
        currentStock: 8,
        stockValue: 15200,
        unitPrice: 1900,
        safetyStock: 60,
        avgDailySales: 15,
      },
    ];

    // 计算最高库存产品
    const highestProducts = mockProducts
      .sort((a, b) => b.stockValue - a.stockValue)
      .slice(0, 10);

    for (const product of highestProducts) {
      const extremeData = new DatapanelInventoryExtremesEntity();
      extremeData.dealerId = dealerId;
      extremeData.dealerName = await this.getDealerName(dealerId);
      extremeData.dataDate = dataDate;
      extremeData.extremeType = 'highest';
      extremeData.productId = product.id;
      extremeData.productName = product.name;
      extremeData.sku = product.sku;
      extremeData.category = product.category;
      extremeData.currentStock = product.currentStock;
      extremeData.stockValue = product.stockValue;
      extremeData.unitPrice = product.unitPrice;
      extremeData.safetyStock = product.safetyStock;
      extremeData.excessDays = Math.max(
        0,
        Math.floor(
          (product.currentStock - product.safetyStock) / product.avgDailySales
        )
      );
      extremeData.lastUpdated = new Date();

      await this.inventoryExtremesRepository.save(extremeData);
    }

    // 计算最低库存产品
    const lowestProducts = mockProducts
      .sort((a, b) => a.currentStock - b.currentStock)
      .slice(0, 10);

    for (const product of lowestProducts) {
      const extremeData = new DatapanelInventoryExtremesEntity();
      extremeData.dealerId = dealerId;
      extremeData.dealerName = await this.getDealerName(dealerId);
      extremeData.dataDate = dataDate;
      extremeData.extremeType = 'lowest';
      extremeData.productId = product.id;
      extremeData.productName = product.name;
      extremeData.sku = product.sku;
      extremeData.category = product.category;
      extremeData.currentStock = product.currentStock;
      extremeData.stockValue = product.stockValue;
      extremeData.unitPrice = product.unitPrice;
      extremeData.safetyStock = product.safetyStock;
      extremeData.shortfallDays = Math.max(
        0,
        Math.floor(
          (product.safetyStock - product.currentStock) / product.avgDailySales
        )
      );
      extremeData.lastUpdated = new Date();

      await this.inventoryExtremesRepository.save(extremeData);
    }
  }

  /**
   * 生成转运状态数据
   */
  async generateTransferStatus(
    dealerId: number,
    dataDate: string
  ): Promise<void> {
    // 模拟转运数据，实际应该查询转运表
    const mockTransferData = {
      transferOrderId: 'TR' + Date.now(),
      fromDealerId: dealerId,
      fromDealerName: await this.getDealerName(dealerId),
      toDealerId: dealerId + 1,
      toDealerName: '目标经销商',
      productQuantity: 150,
      transferValue: 125000,
      transitDays: 2,
      transitHours: 48.5,
      isDelayed: false,
      delayDays: 0,
      carrier: '顺丰速运',
      trackingNumber: 'SF' + Date.now(),
      priority: 'normal',
      productDetails: [
        {
          productId: 1,
          productName: 'iPhone 15 Pro',
          quantity: 50,
          unitPrice: 8999,
        },
        {
          productId: 2,
          productName: 'MacBook Air',
          quantity: 25,
          unitPrice: 7999,
        },
      ],
    };

    const statusData = new DatapanelTransferStatusEntity();
    statusData.dealerId = dealerId;
    statusData.dealerName = await this.getDealerName(dealerId);
    statusData.dataDate = dataDate;
    statusData.transferType = 'normal';
    statusData.transferOrderId = mockTransferData.transferOrderId;
    statusData.fromDealerId = mockTransferData.fromDealerId;
    statusData.fromDealerName = mockTransferData.fromDealerName;
    statusData.toDealerId = mockTransferData.toDealerId;
    statusData.toDealerName = mockTransferData.toDealerName;
    statusData.productQuantity = mockTransferData.productQuantity;
    statusData.transferValue = mockTransferData.transferValue;
    statusData.status = 'completed';
    statusData.transitDays = mockTransferData.transitDays;
    statusData.transitHours = mockTransferData.transitHours;
    statusData.isDelayed = mockTransferData.isDelayed;
    statusData.delayDays = mockTransferData.delayDays;
    statusData.carrier = mockTransferData.carrier;
    statusData.trackingNumber = mockTransferData.trackingNumber;
    statusData.priority = mockTransferData.priority;
    statusData.productDetails = mockTransferData.productDetails;
    statusData.createdAt = new Date();
    statusData.lastUpdated = new Date();

    await this.transferStatusRepository.save(statusData);
  }
}
