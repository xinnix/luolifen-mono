import { Provide } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { format } from 'date-fns';
import { DatapanelDealerDailyReportEntity } from '../entity/dealerDailyReport';
import { DatapanelDealerTrendDataEntity } from '../entity/dealerTrendData';
import { DatapanelProductSalesAnalysisEntity } from '../entity/productSalesAnalysis';
import { DatapanelInventoryAlertEntity } from '../entity/inventoryAlert';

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
}
