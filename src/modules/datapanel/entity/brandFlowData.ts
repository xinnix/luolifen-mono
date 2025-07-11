import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../base/entity/base';

/**
 * 品牌流转数据实体
 * 用于存储品牌维度的流转分析数据，支持品牌流转图表
 */
@Entity('datapanel_brand_flow_data')
@Index('idx_brand_date', ['brandName', 'dataDate'])
@Index('idx_data_date', ['dataDate'])
export class DatapanelBrandFlowDataEntity extends BaseEntity {
  @Column({ comment: '品牌名称' })
  brandName: string;

  @Column({ comment: '品牌ID', nullable: true })
  brandId: number;

  @Column({ type: 'date', comment: '数据日期(YYYY-MM-DD)' })
  dataDate: string;

  // === 流转基础数据 ===
  @Column({ comment: '品牌下产品总数', default: 0 })
  totalProducts: number;

  @Column({ comment: '当日流转数量', default: 0 })
  dailyFlowCount: number;

  @Column({ comment: '当日流转金额', default: 0 })
  dailyFlowAmount: number;

  @Column({ comment: '本月累计流转数量', default: 0 })
  monthlyFlowCount: number;

  @Column({ comment: '本月累计流转金额', default: 0 })
  monthlyFlowAmount: number;

  // === 流转效率指标 ===
  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '平均流转速度(天)',
    default: 0,
  })
  avgFlowSpeed: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '流转效率(%)',
    default: 0,
  })
  flowEfficiency: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '市场占有率(%)',
    default: 0,
  })
  marketShare: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '品牌动销率(%)',
    default: 0,
  })
  brandTurnoverRate: number;

  // === 经销商覆盖 ===
  @Column({ comment: '覆盖经销商数', default: 0 })
  dealerCoverage: number;

  @Column({ comment: '新增经销商数', default: 0 })
  newDealers: number;

  @Column({ comment: '活跃经销商数', default: 0 })
  activeDealers: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '经销商活跃度(%)',
    default: 0,
  })
  dealerActivityRate: number;

  // === 销售表现 ===
  @Column({ comment: '销售数量', default: 0 })
  salesVolume: number;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    comment: '销售金额',
    default: 0,
  })
  salesAmount: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    comment: '平均售价',
    default: 0,
  })
  avgPrice: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '销量增长率(%)',
    default: 0,
  })
  salesGrowthRate: number;

  // === 库存状况 ===
  @Column({ comment: '品牌库存总量', default: 0 })
  totalInventory: number;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    comment: '库存总值',
    default: 0,
  })
  inventoryValue: number;

  @Column({ comment: '安全库存数量', default: 0 })
  safeStockLevel: number;

  @Column({ comment: '库存预警数', default: 0 })
  inventoryWarnings: number;

  // === 流转路径分析 ===
  @Column({ type: 'json', comment: '主要流转路径', nullable: true })
  flowPaths: {
    from: string;
    to: string;
    volume: number;
    percentage: number;
  }[];

  // === 区域分布 ===
  @Column({ type: 'json', comment: '区域分布数据', nullable: true })
  regionDistribution: {
    regionName: string;
    dealerCount: number;
    inventory: number;
    sales: number;
    share: number;
  }[];

  // === 产品结构 ===
  @Column({ type: 'json', comment: '产品结构分析', nullable: true })
  productStructure: {
    categoryName: string;
    productCount: number;
    salesVolume: number;
    revenue: number;
    contribution: number;
  }[];

  // === 趋势数据 ===
  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '流转趋势(%)',
    default: 0,
  })
  flowTrend: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '效率趋势(%)',
    default: 0,
  })
  efficiencyTrend: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '市场份额趋势(%)',
    default: 0,
  })
  marketShareTrend: number;

  // === 质量和状态 ===
  @Column({
    comment: '数据来源: calculated-计算得出, imported-导入, manual-手工录入',
    default: 'calculated',
  })
  dataSource: string;

  @Column({
    comment: '数据质量: good-良好, fair-一般, poor-较差',
    default: 'good',
  })
  dataQuality: string;

  @Column({ type: 'text', comment: '数据备注', nullable: true })
  remark: string;
}
