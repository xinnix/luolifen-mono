import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../base/entity/base';

/**
 * 经销商分布数据实体
 * 用于存储经销商和产品的地理分布、区域统计数据
 */
@Entity('datapanel_dealer_distribution')
@Index('idx_dealer_date', ['dealerId', 'dataDate'])
@Index('idx_region_date', ['regionCode', 'dataDate'])
@Index('idx_data_date', ['dataDate'])
export class DatapanelDealerDistributionEntity extends BaseEntity {
  @Column({ comment: '经销商ID' })
  dealerId: number;

  @Column({ comment: '经销商名称' })
  dealerName: string;

  @Column({ type: 'date', comment: '数据日期(YYYY-MM-DD)' })
  dataDate: string;

  // === 地理信息 ===
  @Column({ comment: '省份' })
  province: string;

  @Column({ comment: '城市' })
  city: string;

  @Column({ comment: '区县' })
  district: string;

  @Column({ comment: '区域代码' })
  regionCode: string;

  @Column({ comment: '区域名称' })
  regionName: string;

  @Column({ type: 'decimal', precision: 10, scale: 6, comment: '经度', nullable: true })
  longitude: number;

  @Column({ type: 'decimal', precision: 10, scale: 6, comment: '纬度', nullable: true })
  latitude: number;

  // === 经销商基本信息 ===
  @Column({ comment: '经销商等级: A-一级, B-二级, C-三级' })
  dealerLevel: string;

  @Column({ comment: '经销商类型: flagship-旗舰店, standard-标准店, mini-迷你店' })
  dealerType: string;

  @Column({ comment: '开业时间', nullable: true })
  openDate: Date;

  @Column({ comment: '经营状态: active-活跃, inactive-不活跃, suspended-暂停' })
  operationStatus: string;

  // === 库存分布 ===
  @Column({ comment: '库存产品种类数', default: 0 })
  inventoryProductCount: number;

  @Column({ comment: '库存总数量', default: 0 })
  totalInventoryCount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, comment: '库存总价值', default: 0 })
  totalInventoryValue: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, comment: '平均库存单价', default: 0 })
  avgInventoryPrice: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '库存周转率', default: 0 })
  inventoryTurnover: number;

  // === 销售表现 ===
  @Column({ comment: '当日销量', default: 0 })
  dailySales: number;

  @Column({ comment: '本月销量', default: 0 })
  monthlySales: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, comment: '本月销售额', default: 0 })
  monthlyRevenue: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '销量增长率(%)', default: 0 })
  salesGrowthRate: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '市场份额(%)', default: 0 })
  marketShare: number;

  // === 产品分布 ===
  @Column({ type: 'json', comment: '品牌分布', nullable: true })
  brandDistribution: {
    brandName: string;
    productCount: number;
    inventoryCount: number;
    salesVolume: number;
    marketShare: number;
  }[];

  @Column({ type: 'json', comment: '产品分类分布', nullable: true })
  categoryDistribution: {
    categoryName: string;
    productCount: number;
    inventoryCount: number;
    salesVolume: number;
    percentage: number;
  }[];

  @Column({ type: 'json', comment: '热销产品Top5', nullable: true })
  topProducts: {
    productId: number;
    productName: string;
    salesVolume: number;
    inventory: number;
    rank: number;
  }[];

  // === 流转数据 ===
  @Column({ comment: '当日入库数量', default: 0 })
  dailyInbound: number;

  @Column({ comment: '当日出库数量', default: 0 })
  dailyOutbound: number;

  @Column({ comment: '转运中数量', default: 0 })
  inTransitCount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '平均补货周期(天)', default: 0 })
  avgReplenishmentCycle: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '供应链效率(%)', default: 0 })
  supplyChainEfficiency: number;

  // === 预警信息 ===
  @Column({ comment: '库存预警数', default: 0 })
  inventoryAlerts: number;

  @Column({ comment: '缺货预警数', default: 0 })
  stockoutAlerts: number;

  @Column({ comment: '滞销预警数', default: 0 })
  slowMovingAlerts: number;

  @Column({ comment: '总预警数', default: 0 })
  totalAlerts: number;

  @Column({ comment: '预警处理率(%)', default: 0 })
  alertHandlingRate: number;

  // === 服务水平 ===
  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '服务评分(1-5分)', default: 0 })
  serviceScore: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '客户满意度(%)', default: 0 })
  customerSatisfaction: number;

  @Column({ comment: '订单及时率(%)', default: 0 })
  orderFulfillmentRate: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '配送及时率(%)', default: 0 })
  deliveryTimelinessRate: number;

  // === 竞争态势 ===
  @Column({ comment: '同区域竞争对手数', default: 0 })
  localCompetitors: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '区域竞争优势(%)', default: 0 })
  competitiveAdvantage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '价格竞争力指数', default: 0 })
  priceCompetitiveness: number;

  // === 发展潜力 ===
  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '区域市场潜力评分', default: 0 })
  marketPotential: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '成长潜力评分', default: 0 })
  growthPotential: number;

  @Column({ comment: '是否重点经销商', default: false })
  isKeyDealer: boolean;

  @Column({ comment: '发展阶段: startup-初创期, growth-成长期, mature-成熟期, expansion-扩张期' })
  developmentStage: string;

  // === 区域统计（该经销商所在区域的汇总数据） ===
  @Column({ comment: '区域内经销商总数', default: 0 })
  regionDealerCount: number;

  @Column({ comment: '区域总库存', default: 0 })
  regionTotalInventory: number;

  @Column({ comment: '区域总销量', default: 0 })
  regionTotalSales: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '区域市场占有率(%)', default: 0 })
  regionMarketShare: number;

  // === 趋势数据 ===
  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '库存变化趋势(%)', default: 0 })
  inventoryTrend: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '销售变化趋势(%)', default: 0 })
  salesTrend: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, comment: '市场份额变化趋势(%)', default: 0 })
  marketShareTrend: number;

  // === 质量和状态 ===
  @Column({ comment: '数据来源: system-系统采集, manual-手工录入, import-数据导入', default: 'system' })
  dataSource: string;

  @Column({ comment: '数据质量: excellent-优秀, good-良好, fair-一般, poor-较差', default: 'good' })
  dataQuality: string;

  @Column({ type: 'datetime', comment: '最后更新时间', nullable: true })
  lastUpdated: Date;

  @Column({ type: 'text', comment: '备注信息', nullable: true })
  remark: string;
}