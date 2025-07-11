import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../base/entity/base';

/**
 * 平台日报实体
 * 每日凌晨定时生成，汇总前一天的全平台运营数据
 */
@Entity('datapanel_platform_daily_report')
@Index('idx_report_date', ['reportDate'])
export class DatapanelPlatformDailyReportEntity extends BaseEntity {
  @Column({ type: 'date', comment: '报告日期(YYYY-MM-DD)' })
  reportDate: string;

  // === 生产统计 ===
  @Column({ comment: '总产品数', default: 0 })
  totalProducts: number;

  @Column({ comment: '产品代码总数', default: 0 })
  totalProductCodes: number;

  @Column({ comment: '当日生产量', default: 0 })
  dailyProduction: number;

  @Column({ comment: '本月累计生产', default: 0 })
  monthlyProduction: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '生产增长率(%)', default: 0 })
  productionGrowthRate: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '产能利用率(%)', default: 0 })
  capacityUtilization: number;

  // === 流转统计 ===
  @Column({ comment: '流转中产品数', default: 0 })
  productsInCirculation: number;

  @Column({ comment: '当日转运总数', default: 0 })
  dailyTransfers: number;

  @Column({ comment: '本月累计转运', default: 0 })
  monthlyTransfers: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '平均流转速度(天)', default: 0 })
  avgFlowSpeed: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '流转效率(%)', default: 0 })
  flowEfficiency: number;

  // === 经销商库存统计 ===
  @Column({ comment: '总经销商数', default: 0 })
  totalDealers: number;

  @Column({ comment: '活跃经销商数', default: 0 })
  activeDealers: number;

  @Column({ comment: '经销商总库存量', default: 0 })
  totalDealerInventory: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, comment: '经销商库存总值', default: 0 })
  totalInventoryValue: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, comment: '平均库存水平', default: 0 })
  avgInventoryLevel: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '库存周转率(%)', default: 0 })
  inventoryTurnoverRate: number;

  // === 预警统计 ===
  @Column({ comment: '紧急预警总数', default: 0 })
  urgentWarnings: number;

  @Column({ comment: '重要预警总数', default: 0 })
  highWarnings: number;

  @Column({ comment: '一般预警总数', default: 0 })
  normalWarnings: number;

  @Column({ comment: '库存不足预警数', default: 0 })
  lowStockWarnings: number;

  @Column({ comment: '滞销预警数', default: 0 })
  slowMovingWarnings: number;

  @Column({ comment: '积压预警数', default: 0 })
  overstockWarnings: number;

  // === 销售统计 ===
  @Column({ comment: '平台总销量', default: 0 })
  totalSales: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, comment: '平台总营收', default: 0 })
  totalRevenue: number;

  @Column({ comment: '活跃产品数', default: 0 })
  activeProducts: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '整体动销率(%)', default: 0 })
  overallTurnoverRate: number;

  // === 品牌分析 ===
  @Column({ type: 'json', comment: '品牌流转统计', nullable: true })
  brandFlowStats: {
    brandName: string;
    totalFlow: number;
    avgSpeed: number;
    efficiency: number;
    marketShare: number;
  }[];

  // === 区域分析 ===
  @Column({ type: 'json', comment: '区域分布统计', nullable: true })
  regionDistribution: {
    regionName: string;
    dealerCount: number;
    inventoryAmount: number;
    salesVolume: number;
    marketShare: number;
  }[];

  // === 热销产品排行 ===
  @Column({ type: 'json', comment: '热销产品Top10', nullable: true })
  topSellingProducts: {
    productId: number;
    productName: string;
    salesVolume: number;
    revenue: number;
    rank: number;
  }[];

  // === 滞销产品排行 ===
  @Column({ type: 'json', comment: '滞销产品列表', nullable: true })
  slowMovingProducts: {
    productId: number;
    productName: string;
    stockLevel: number;
    lastSaleDate: string;
    daysWithoutSale: number;
  }[];

  // === 趋势数据（对比前一天） ===
  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '生产量增长率(%)', default: 0 })
  productionTrend: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '流转量增长率(%)', default: 0 })
  circulationTrend: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '库存变化率(%)', default: 0 })
  inventoryTrend: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '销量增长率(%)', default: 0 })
  salesTrend: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '预警数量变化率(%)', default: 0 })
  warningTrend: number;

  // === 质量指标 ===
  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '数据完整度(%)', default: 100 })
  dataCompleteness: number;

  @Column({ comment: '数据状态: pending-待处理, processing-计算中, completed-已完成, failed-失败', default: 'pending' })
  status: string;

  @Column({ type: 'text', comment: '备注/错误信息', nullable: true })
  remark: string;

  @Column({ type: 'datetime', comment: '数据生成时间', nullable: true })
  generatedAt: Date;
}