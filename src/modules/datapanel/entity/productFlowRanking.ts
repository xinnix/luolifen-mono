import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../base/entity/base';

/**
 * 产品流转排行实体
 * 用于存储产品流转排名和热销/滞销分析数据
 */
@Entity('datapanel_product_flow_ranking')
@Index('idx_product_date_type', ['productId', 'dataDate', 'rankingType'])
@Index('idx_ranking_date', ['dataDate', 'rankingType'])
@Index('idx_rank_score', ['rankScore'])
export class DatapanelProductFlowRankingEntity extends BaseEntity {
  @Column({ comment: '产品ID' })
  productId: number;

  @Column({ comment: '产品名称' })
  productName: string;

  @Column({ comment: '产品分类' })
  productCategory: string;

  @Column({ comment: '品牌名称' })
  brandName: string;

  @Column({ type: 'date', comment: '数据日期(YYYY-MM-DD)' })
  dataDate: string;

  @Column({ comment: '排行类型: hot-热销排行, slow-滞销排行, flow-流转排行, turnover-动销排行' })
  rankingType: string;

  // === 排名信息 ===
  @Column({ comment: '排名位置(1为最高)', default: 0 })
  rankPosition: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, comment: '排名得分', default: 0 })
  rankScore: number;

  @Column({ comment: '上期排名', default: 0 })
  previousRank: number;

  @Column({ comment: '排名变化', default: 0 })
  rankChange: number;

  // === 销售数据 ===
  @Column({ comment: '当日销量', default: 0 })
  dailySales: number;

  @Column({ comment: '7天销量', default: 0 })
  weeklySales: number;

  @Column({ comment: '30天销量', default: 0 })
  monthlySales: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, comment: '30天销售额', default: 0 })
  monthlyRevenue: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '销量增长率(%)', default: 0 })
  salesGrowthRate: number;

  // === 流转数据 ===
  @Column({ comment: '当日流转数量', default: 0 })
  dailyFlowCount: number;

  @Column({ comment: '30天流转数量', default: 0 })
  monthlyFlowCount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '流转速度(天)', default: 0 })
  flowSpeed: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '流转效率(%)', default: 0 })
  flowEfficiency: number;

  @Column({ comment: '流转覆盖经销商数', default: 0 })
  flowDealerCount: number;

  // === 库存数据 ===
  @Column({ comment: '总库存数量', default: 0 })
  totalInventory: number;

  @Column({ comment: '平均库存', default: 0 })
  avgInventory: number;

  @Column({ comment: '安全库存', default: 0 })
  safeStock: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '库存周转率', default: 0 })
  inventoryTurnover: number;

  @Column({ comment: '库存天数', default: 0 })
  inventoryDays: number;

  // === 动销数据 ===
  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '动销率(%)', default: 0 })
  turnoverRate: number;

  @Column({ comment: '动销经销商数', default: 0 })
  activeDealers: number;

  @Column({ comment: '总经销商数', default: 0 })
  totalDealers: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '经销商覆盖率(%)', default: 0 })
  dealerCoverageRate: number;

  // === 市场表现 ===
  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '市场占有率(%)', default: 0 })
  marketShare: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, comment: '平均售价', default: 0 })
  avgPrice: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '毛利率(%)', default: 0 })
  grossMargin: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, comment: '贡献利润', default: 0 })
  profitContribution: number;

  // === 特殊标识 ===
  @Column({ comment: '是否新品', default: false })
  isNewProduct: boolean;

  @Column({ comment: '是否季节性产品', default: false })
  isSeasonalProduct: boolean;

  @Column({ comment: '是否促销产品', default: false })
  isPromotionProduct: boolean;

  @Column({ comment: '产品生命周期阶段: introduction-导入期, growth-成长期, maturity-成熟期, decline-衰退期' })
  lifeCycleStage: string;

  // === 预警信息 ===
  @Column({ comment: '是否有预警', default: false })
  hasWarning: boolean;

  @Column({ comment: '预警类型: stock_low-库存不足, slow_moving-滞销, overstocked-积压, price_drop-价格下降' })
  warningType: string;

  @Column({ comment: '预警级别: urgent-紧急, high-重要, normal-一般' })
  warningLevel: string;

  // === 趋势分析 ===
  @Column({ type: 'json', comment: '历史趋势数据(最近30天)', nullable: true })
  trendData: {
    date: string;
    sales: number;
    inventory: number;
    flow: number;
    rank: number;
  }[];

  // === 建议措施 ===
  @Column({ comment: '建议操作: maintain-保持现状, promote-促销推广, restock-补充库存, optimize-优化流转, discontinue-停产处理' })
  recommendedAction: string;

  @Column({ type: 'text', comment: '建议描述', nullable: true })
  actionDescription: string;

  @Column({ comment: '优先级: high-高, medium-中, low-低', default: 'medium' })
  actionPriority: string;

  // === 关联数据 ===
  @Column({ comment: '关联促销活动ID', nullable: true })
  relatedPromotionId: number;

  @Column({ comment: '关联采购计划ID', nullable: true })
  relatedProcurementId: number;

  // === 计算参数 ===
  @Column({ type: 'json', comment: '排名计算参数', nullable: true })
  rankingFactors: {
    salesWeight: number;
    flowWeight: number;
    turnoverWeight: number;
    marketShareWeight: number;
    profitWeight: number;
  };

  @Column({ comment: '数据质量: good-良好, fair-一般, poor-较差', default: 'good' })
  dataQuality: string;
}