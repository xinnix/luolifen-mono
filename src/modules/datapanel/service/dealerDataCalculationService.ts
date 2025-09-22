import { Provide } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { format } from 'date-fns';
import { DatapanelDealerDailyReportEntity } from '../entity/dealerDailyReport';
import { DatapanelDealerTrendDataEntity } from '../entity/dealerTrendData';
import { DatapanelProductSalesAnalysisEntity } from '../entity/productSalesAnalysis';
import { DatapanelInventoryAlertEntity } from '../entity/inventoryAlert';
import { DatapanelInventoryExtremesEntity } from '../entity/inventoryExtremes';
import { DatapanelTransferStatusEntity } from '../entity/transferStatus';
import { DatapanelFlowStatisticsEntity } from '../entity/flowStatistics';
import { DatapanelCategoryDistributionEntity } from '../entity/categoryDistribution';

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

    // 计算销售数据
    const salesData = await this.calculateSalesMetrics(dealerId, reportDate);

    // 计算转运数据
    const transferData = await this.calculateTransferMetrics(
      dealerId,
      reportDate
    );
    // 计算预警数据
    const warningData = await this.calculateWarningMetrics(
      dealerId,
      reportDate
    );
    // 计算产品分类统计
    const categoryStats = await this.calculateCategoryStats(
      dealerId,
      reportDate
    );
    // 计算趋势数据（对比前一天）
    const trendData = await this.calculateTrendData(dealerId, reportDate);

    const dailyReport = new DatapanelDealerDailyReportEntity();
    dailyReport.dealerId = dealerId;
    dailyReport.dealerName = dealer?.name || '';
    dailyReport.reportDate = reportDate;

    // 库存相关
    Object.assign(dailyReport, inventoryData);

    // 销售相关
    Object.assign(dailyReport, salesData);

    // 转运相关
    Object.assign(dailyReport, transferData);

    // 预警相关
    Object.assign(dailyReport, warningData);

    // 产品分类统计
    dailyReport.categoryStats = categoryStats;

    // 趋势数据
    Object.assign(dailyReport, trendData);

    dailyReport.status = 'completed';
    dailyReport.generatedAt = new Date();

    return await this.dealerDailyReportRepository.save(dailyReport);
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
        case 'sales':
          Object.assign(
            trendData,
            await this.calculateSalesTrend(dealerId, dataDate)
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

  /**
   * 生成产品销售分析数据
   */
  async generateProductSalesAnalysis(
    dealerId: number,
    reportDate: string
  ): Promise<void> {
    const products = await this.getDealerProducts(dealerId);

    for (const product of products) {
      const analysis = new DatapanelProductSalesAnalysisEntity();
      analysis.dealerId = dealerId;
      analysis.productId = product.id;
      analysis.productName = product.name;
      analysis.productCategory = product.category;
      analysis.reportDate = reportDate;

      // 计算销售数据
      const salesMetrics = await this.calculateProductSalesMetrics(
        dealerId,
        product.id,
        reportDate
      );
      Object.assign(analysis, salesMetrics);

      // 计算库存数据
      const stockMetrics = await this.calculateProductStockMetrics(
        dealerId,
        product.id,
        reportDate
      );
      Object.assign(analysis, stockMetrics);

      // 计算排名
      const rankingData = await this.calculateProductRanking(
        dealerId,
        product.id,
        reportDate
      );
      Object.assign(analysis, rankingData);

      // 计算趋势
      const trendMetrics = await this.calculateProductTrendMetrics(
        dealerId,
        product.id,
        reportDate
      );
      Object.assign(analysis, trendMetrics);

      // 生成标签和建议
      const analysis_result = this.analyzeProductStatus(analysis);
      Object.assign(analysis, analysis_result);

      await this.productSalesAnalysisRepository.save(analysis);
    }
  }

  /**
   * 生成库存预警数据
   */
  async generateInventoryAlerts(dealerId: number): Promise<void> {
    const products = await this.getDealerProducts(dealerId);

    for (const product of products) {
      const stockData = await this.getProductStockData(dealerId, product.id);
      const salesData = await this.getProductSalesData(dealerId, product.id);

      // 检查是否需要生成预警
      const alertConditions = this.checkAlertConditions(stockData, salesData);

      if (alertConditions.needAlert) {
        const alert = new DatapanelInventoryAlertEntity();
        alert.dealerId = dealerId;
        alert.dealerName = await this.getDealerName(dealerId);
        alert.productId = product.id;
        alert.productName = product.name;
        alert.productCategory = product.category;

        // 设置预警信息
        Object.assign(alert, alertConditions.alertInfo);

        // 设置库存数据
        Object.assign(alert, stockData);

        // 设置销售数据
        Object.assign(alert, salesData);

        // 计算优先级
        alert.priorityScore = this.calculatePriorityScore(stockData, salesData);
        alert.priorityFactors = this.calculatePriorityFactors(
          stockData,
          salesData
        );

        // 生成建议
        const suggestion = this.generateSuggestion(
          stockData,
          salesData,
          alertConditions.alertType
        );
        Object.assign(alert, suggestion);

        // 设置预警状态
        alert.status = 'pending';
        alert.isAutoGenerated = true;
        alert.alertSource = 'system';
        alert.triggerConditions = alertConditions.conditions;

        await this.inventoryAlertRepository.save(alert);
      }
    }
  }

  // 私有方法：获取经销商信息
  private async getDealerInfo(dealerId: number) {
    // 这里应该调用经销商模块的服务来获取经销商信息
    // 暂时返回模拟数据
    return { id: dealerId, name: `经销商${dealerId}` };
  }

  // 私有方法：计算库存指标
  private async calculateInventoryMetrics(
    dealerId: number,
    reportDate: string
  ) {
    // 这里应该查询实际的库存数据
    // 暂时返回模拟计算结果
    return {
      totalSku: 156,
      totalInventory: 3420,
      totalInventoryValue: 85600.5,
      normalStockSku: 132,
      lowStockSku: 18,
      outOfStockSku: 6,
      dailyInbound: 245,
      dailyOutbound: 198,
      monthlyInbound: 7350,
      monthlyOutbound: 6840,
      inboundRatio: 55.3,
      outboundRatio: 44.7,
    };
  }

  // 私有方法：计算销售指标
  private async calculateSalesMetrics(dealerId: number, reportDate: string) {
    return {
      dailySales: 198,
      dailyRevenue: 4950.8,
      turnoverRate: 75.6,
      hotProducts: 23,
      normalProducts: 98,
      slowProducts: 35,
    };
  }

  // 私有方法：计算转运指标
  private async calculateTransferMetrics(dealerId: number, reportDate: string) {
    return {
      transferInTransit: 12,
      transferCompleted: 8,
      avgTransferTime: 2.5,
      pendingShipment: 15,
      arrivedOrders: 22,
      delayedOrders: 3,
    };
  }

  // 私有方法：计算预警指标
  private async calculateWarningMetrics(dealerId: number, reportDate: string) {
    return {
      urgentWarnings: 3,
      highWarnings: 8,
      normalWarnings: 12,
      outOfStockWarnings: 6,
      lowStockWarnings: 18,
      slowMovingWarnings: 9,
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
  private async calculateTrendData(dealerId: number, reportDate: string) {
    return {
      skuGrowthRate: 2.3,
      inventoryChangeRate: -1.8,
      salesGrowthRate: 5.6,
      revenueGrowthRate: 7.2,
      turnoverRateChange: 1.2,
    };
  }

  // 其他私有方法的实现...
  private async calculateInventoryTrend(dealerId: number, dataDate: string) {
    return {
      inventoryCount: 3420,
      inboundCount: 245,
      outboundCount: 198,
      salesCount: 198,
    };
  }

  private async calculateSalesTrend(dealerId: number, dataDate: string) {
    return {
      salesAmount: 4950.8,
      orderCount: 28,
      avgOrderValue: 176.81,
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

  private async getDealerProducts(dealerId: number) {
    return [
      { id: 1, name: '产品A', category: '电子产品' },
      { id: 2, name: '产品B', category: '家居用品' },
      { id: 3, name: '产品C', category: '服装配饰' },
    ];
  }

  private async calculateProductSalesMetrics(
    dealerId: number,
    productId: number,
    reportDate: string
  ) {
    return {
      dailySales: 12,
      weekSales: 85,
      monthSales: 360,
      quarterSales: 1080,
      monthRevenue: 18900.5,
    };
  }

  private async calculateProductStockMetrics(
    dealerId: number,
    productId: number,
    reportDate: string
  ) {
    return {
      currentStock: 156,
      safeStock: 50,
      stockDays: 15,
    };
  }

  private async calculateProductRanking(
    dealerId: number,
    productId: number,
    reportDate: string
  ) {
    return {
      salesRank: 5,
      revenueRank: 3,
      turnoverRank: 8,
    };
  }

  private async calculateProductTrendMetrics(
    dealerId: number,
    productId: number,
    reportDate: string
  ) {
    return {
      salesTrend: 5.6,
      stockTrend: -2.1,
    };
  }

  private analyzeProductStatus(analysis: DatapanelProductSalesAnalysisEntity) {
    // 根据销售和库存数据分析产品状态
    let salesStatus = 'normal';
    let stockLevel = 'normal';
    let hasWarning = false;
    let warningType = '';
    let suggestion = 'no_action';

    // 销售状态分析
    if (analysis.monthSales > 500) {
      salesStatus = 'hot';
    } else if (analysis.monthSales < 50) {
      salesStatus = 'slow';
      hasWarning = true;
      warningType = 'slow_moving';
      suggestion = 'promote';
    } else if (analysis.monthSales === 0) {
      salesStatus = 'dead';
      hasWarning = true;
      warningType = 'slow_moving';
      suggestion = 'clearance';
    }

    // 库存状态分析
    if (analysis.currentStock === 0) {
      stockLevel = 'out';
      hasWarning = true;
      warningType = 'stock_out';
      suggestion = 'restock';
    } else if (analysis.currentStock < analysis.safeStock) {
      stockLevel = 'low';
      hasWarning = true;
      warningType = 'stock_low';
      suggestion = 'restock';
    } else if (analysis.currentStock > analysis.safeStock * 3) {
      stockLevel = 'high';
      if (salesStatus === 'slow') {
        hasWarning = true;
        warningType = 'overstocked';
        suggestion = 'promote';
      }
    }

    return {
      salesStatus,
      stockLevel,
      hasWarning,
      warningType,
      suggestion,
      suggestionDesc: this.generateSuggestionDesc(suggestion, analysis),
      avgDailySales: analysis.monthSales / 30,
      inventoryTurnover: analysis.monthSales / (analysis.currentStock || 1),
      grossMargin: 25.5,
      historyTrend: this.generateHistoryTrend(),
      dataQuality: 'good',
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

  private generateHistoryTrend() {
    const trend = [];
    const today = new Date();
    for (let i = 29; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      trend.push({
        date: format(date, 'yyyy-MM-dd'),
        sales: Math.floor(Math.random() * 20) + 5,
        stock: Math.floor(Math.random() * 100) + 50,
      });
    }
    return trend;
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

  /**
   * 生成流水统计数据
   */
  async generateFlowStatistics(
    dealerId: number,
    dataDate: string
  ): Promise<void> {
    // 模拟流水数据，实际应该查询进出库流水表
    const mockFlowData = {
      totalOrders: 45,
      totalQuantity: 1250,
      totalAmount: 2850000,
      averagePrice: 2280,
      maxQuantity: 150,
      minQuantity: 5,
      maxAmount: 525000,
      minAmount: 9500,
      productVarieties: 25,
      mainCategory: '智能手机',
      mainCategoryRatio: 65.5,
      hourlyDistribution: [
        {
          hour: 9,
          orderCount: 8,
          quantity: 180,
          amount: 410400,
        },
        {
          hour: 10,
          orderCount: 12,
          quantity: 285,
          amount: 649800,
        },
        {
          hour: 14,
          orderCount: 15,
          quantity: 320,
          amount: 729600,
        },
        {
          hour: 16,
          orderCount: 10,
          quantity: 465,
          amount: 1060200,
        },
      ],
      categoryStats: [
        {
          categoryId: 1,
          categoryName: '智能手机',
          quantity: 820,
          amount: 1867400,
          ratio: 65.5,
        },
        {
          categoryId: 2,
          categoryName: '笔记本电脑',
          quantity: 280,
          amount: 638000,
          ratio: 22.4,
        },
        {
          categoryId: 3,
          categoryName: '音频设备',
          quantity: 150,
          amount: 344600,
          ratio: 12.1,
        },
      ],
    };

    const statisticsData = new DatapanelFlowStatisticsEntity();
    statisticsData.dealerId = dealerId;
    statisticsData.dealerName = await this.getDealerName(dealerId);
    statisticsData.dataDate = dataDate;
    statisticsData.flowType = 'inbound';
    statisticsData.totalOrders = mockFlowData.totalOrders;
    statisticsData.totalQuantity = mockFlowData.totalQuantity;
    statisticsData.totalAmount = mockFlowData.totalAmount;
    statisticsData.averagePrice = mockFlowData.averagePrice;
    statisticsData.maxQuantity = mockFlowData.maxQuantity;
    statisticsData.minQuantity = mockFlowData.minQuantity;
    statisticsData.maxAmount = mockFlowData.maxAmount;
    statisticsData.minAmount = mockFlowData.minAmount;
    statisticsData.productVarieties = mockFlowData.productVarieties;
    statisticsData.mainCategory = mockFlowData.mainCategory;
    statisticsData.mainCategoryRatio = mockFlowData.mainCategoryRatio;
    statisticsData.hourlyDistribution = mockFlowData.hourlyDistribution;
    statisticsData.categoryStats = mockFlowData.categoryStats;
    statisticsData.createdAt = new Date();
    statisticsData.lastUpdated = new Date();
    statisticsData.status = 'active';

    await this.flowStatisticsRepository.save(statisticsData);
  }

  /**
   * 生成产品分类分布数据
   */
  async generateCategoryDistribution(
    dealerId: number,
    dataDate: string
  ): Promise<void> {
    // 模拟分类数据，实际应该查询产品分类表
    const mockCategories = [
      {
        id: 1,
        name: '智能手机',
        productCount: 15,
        stockQuantity: 820,
        stockValue: 1867400,
        salesQuantity: 285,
        salesAmount: 649800,
        stockRatio: 65.5,
        salesRatio: 68.2,
        turnoverRate: 0.35,
        ranking: 1,
        isTopThree: true,
        productDetails: [
          {
            productId: 1,
            productName: 'iPhone 15 Pro',
            stockQuantity: 450,
            salesQuantity: 150,
            stockValue: 1024650,
            salesAmount: 341550,
          },
          {
            productId: 2,
            productName: 'Samsung Galaxy S24',
            stockQuantity: 370,
            salesQuantity: 135,
            stockValue: 842750,
            salesAmount: 308250,
          },
        ],
      },
      {
        id: 2,
        name: '笔记本电脑',
        productCount: 8,
        stockQuantity: 280,
        stockValue: 638000,
        salesQuantity: 95,
        salesAmount: 216500,
        stockRatio: 22.4,
        salesRatio: 22.8,
        turnoverRate: 0.34,
        ranking: 2,
        isTopThree: true,
        productDetails: [
          {
            productId: 3,
            productName: 'MacBook Pro 16"',
            stockQuantity: 125,
            salesQuantity: 42,
            stockValue: 437500,
            salesAmount: 147000,
          },
          {
            productId: 4,
            productName: 'Dell XPS 15',
            stockQuantity: 155,
            salesQuantity: 53,
            stockValue: 200500,
            salesAmount: 69500,
          },
        ],
      },
      {
        id: 3,
        name: '音频设备',
        productCount: 12,
        stockQuantity: 150,
        stockValue: 344600,
        salesQuantity: 38,
        salesAmount: 87400,
        stockRatio: 12.1,
        salesRatio: 9.0,
        turnoverRate: 0.25,
        ranking: 3,
        isTopThree: true,
        productDetails: [
          {
            productId: 5,
            productName: 'AirPods Pro 2',
            stockQuantity: 85,
            salesQuantity: 22,
            stockValue: 161500,
            salesAmount: 41800,
          },
          {
            productId: 6,
            productName: 'Sony WH-1000XM5',
            stockQuantity: 65,
            salesQuantity: 16,
            stockValue: 183100,
            salesAmount: 45600,
          },
        ],
      },
    ];

    for (const category of mockCategories) {
      const distributionData = new DatapanelCategoryDistributionEntity();
      distributionData.dealerId = dealerId;
      distributionData.dealerName = await this.getDealerName(dealerId);
      distributionData.dataDate = dataDate;
      distributionData.categoryId = category.id;
      distributionData.categoryName = category.name;
      distributionData.productCount = category.productCount;
      distributionData.stockQuantity = category.stockQuantity;
      distributionData.stockValue = category.stockValue;
      distributionData.salesQuantity = category.salesQuantity;
      distributionData.salesAmount = category.salesAmount;
      distributionData.stockRatio = category.stockRatio;
      distributionData.salesRatio = category.salesRatio;
      distributionData.turnoverRate = category.turnoverRate;
      distributionData.ranking = category.ranking;
      distributionData.isTopThree = category.isTopThree;
      distributionData.isOthers = false;
      distributionData.productDetails = category.productDetails;
      distributionData.createdAt = new Date();
      distributionData.lastUpdated = new Date();
      distributionData.status = 'active';

      await this.categoryDistributionRepository.save(distributionData);
    }
  }

  /**
   * 计算转运状态指标
   */
  private async calculateTransferStatusMetrics(
    dealerId: number,
    dataDate: string
  ) {
    // 模拟数据，实际应该查询转运表
    return {
      totalTransfers: 45,
      pendingTransfers: 12,
      completedTransfers: 28,
      cancelledTransfers: 5,
      avgTransitTime: 2.5,
      delayedTransfers: 3,
      productDetails: [
        {
          productId: 1,
          productName: '产品A',
          quantity: 100,
          status: 'pending',
        },
        {
          productId: 2,
          productName: '产品B',
          quantity: 200,
          status: 'completed',
        },
      ],
    };
  }

  /**
   * 计算流水统计指标
   */
  private async calculateFlowStatisticsMetrics(
    dealerId: number,
    dataDate: string
  ) {
    // 模拟数据，实际应该查询流水表
    return {
      totalInbound: 1250,
      totalOutbound: 980,
      netFlow: 270,
      inboundValue: 2500000,
      outboundValue: 1960000,
      avgUnitValue: 2000,
      peakHour: 14,
      hourlyDistribution: Array.from({ length: 24 }, (_, i) => ({
        hour: i,
        inbound: Math.floor(Math.random() * 100),
        outbound: Math.floor(Math.random() * 80),
      })),
      categoryBreakdown: [
        { category: '智能手机', inbound: 500, outbound: 400, value: 1000000 },
        { category: '笔记本电脑', inbound: 300, outbound: 250, value: 750000 },
      ],
    };
  }

  /**
   * 计算产品分类分布指标
   */
  private async calculateCategoryDistributionMetrics(
    dealerId: number,
    dataDate: string
  ) {
    // 模拟数据，实际应该查询产品分类表
    return [
      {
        id: 1,
        name: '智能手机',
        parentId: null,
        level: 1,
        inventoryCount: 1500,
        inventoryValue: 3000000,
        salesCount: 800,
        salesValue: 1600000,
        turnoverRate: 0.53,
        profitMargin: 0.15,
        rank: 1,
        marketShare: 0.35,
        productDetails: [
          { productId: 1, productName: 'iPhone 15', stock: 500, sales: 300 },
          { productId: 2, productName: 'Samsung S24', stock: 400, sales: 250 },
        ],
      },
      {
        id: 2,
        name: '笔记本电脑',
        parentId: null,
        level: 1,
        inventoryCount: 800,
        inventoryValue: 2400000,
        salesCount: 400,
        salesValue: 1200000,
        turnoverRate: 0.5,
        profitMargin: 0.18,
        rank: 2,
        marketShare: 0.28,
        productDetails: [
          { productId: 3, productName: 'MacBook Pro', stock: 300, sales: 150 },
          { productId: 4, productName: 'Dell XPS', stock: 250, sales: 120 },
        ],
      },
    ];
  }
}
