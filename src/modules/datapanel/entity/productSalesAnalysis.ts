import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../base/entity/base';

/**
 * 产品销售分析实体
 * 用于存储产品的畅销/滞销分析数据
 */
@Entity('datapanel_product_sales_analysis')
@Index('idx_dealer_product', ['dealerId', 'productId'])
@Index('idx_report_date', ['reportDate'])
@Index('idx_sales_rank', ['salesRank'])
export class DatapanelProductSalesAnalysisEntity extends BaseEntity {
  @Column({ comment: '经销商ID' })
  dealerId: number;

  @Column({ comment: '产品ID' })
  productId: number;

  @Column({ comment: '产品名称' })
  productName: string;

  @Column({ comment: '产品分类' })
  productCategory: string;

  @Column({ type: 'date', comment: '报告日期(YYYY-MM-DD)' })
  reportDate: string;

  // === 销售数据 ===
  @Column({ comment: '当日销量', default: 0 })
  dailySales: number;

  @Column({ comment: '7天销量', default: 0 })
  weekSales: number;

  @Column({ comment: '30天销量', default: 0 })
  monthSales: number;

  @Column({ comment: '90天销量', default: 0 })
  quarterSales: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, comment: '30天销售额', default: 0 })
  monthRevenue: number;

  // === 库存数据 ===
  @Column({ comment: '当前库存', default: 0 })
  currentStock: number;

  @Column({ comment: '安全库存', default: 0 })
  safeStock: number;

  @Column({ comment: '库存天数(按当前销售速度)', default: 0 })
  stockDays: number;

  // === 排名数据 ===
  @Column({ comment: '销量排名(1为最高)', default: 0 })
  salesRank: number;

  @Column({ comment: '营收排名', default: 0 })
  revenueRank: number;

  @Column({ comment: '库存周转排名', default: 0 })
  turnoverRank: number;

  // === 趋势数据 ===
  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '销量增长率(%)对比上周', default: 0 })
  salesTrend: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '库存变化率(%)对比上周', default: 0 })
  stockTrend: number;

  // === 分类标签 ===
  @Column({ comment: '销售状态: hot-畅销, normal-正常, slow-滞销, dead-死库存' })
  salesStatus: string;

  @Column({ comment: '库存状态: high-库存充足, normal-正常, low-偏低, out-缺货' })
  stockLevel: string;

  // === 预警和建议 ===
  @Column({ comment: '是否有预警', default: false })
  hasWarning: boolean;

  @Column({ comment: '预警类型: stock_low-库存不足, stock_out-缺货, slow_moving-滞销, overstocked-积压' })
  warningType: string;

  @Column({ comment: '建议操作: restock-补货, promote-促销, adjust_price-调价, clearance-清仓, no_action-无需操作' })
  suggestion: string;

  @Column({ type: 'text', comment: '建议描述', nullable: true })
  suggestionDesc: string;

  // === 计算指标 ===
  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '平均日销量', default: 0 })
  avgDailySales: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '库存周转率(次/月)', default: 0 })
  inventoryTurnover: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, comment: '毛利率(%)', default: 0 })
  grossMargin: number;

  // === 扩展数据 ===
  @Column({ type: 'json', comment: '历史趋势数据(最近30天)', nullable: true })
  historyTrend: {
    date: string;
    sales: number;
    stock: number;
  }[];

  @Column({ comment: '数据质量: good-良好, fair-一般, poor-较差', default: 'good' })
  dataQuality: string;
}