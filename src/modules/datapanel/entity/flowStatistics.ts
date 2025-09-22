import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../base/entity/base';

/**
 * 流水统计实体
 * 用于存储经销商进出库流水的统计数据
 */
@Entity('datapanel_flow_statistics')
@Index('idx_dealer_date', ['dealerId', 'dataDate'])
@Index('idx_flow_type', ['flowType'])
export class DatapanelFlowStatisticsEntity extends BaseEntity {
  @Column({ comment: '经销商ID' })
  dealerId: number;

  @Column({ comment: '经销商名称' })
  dealerName: string;

  @Column({ type: 'date', comment: '数据日期(YYYY-MM-DD)' })
  dataDate: string;

  @Column({
    comment: '流水类型: inbound-入库, outbound-出库',
  })
  flowType: string;

  @Column({ comment: '总单据数', default: 0 })
  totalOrders: number;

  @Column({ comment: '总产品数量', default: 0 })
  totalQuantity: number;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    comment: '总金额',
    default: 0,
  })
  totalAmount: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    comment: '平均单价',
    default: 0,
  })
  averagePrice: number;

  @Column({ comment: '最大单笔数量', default: 0 })
  maxQuantity: number;

  @Column({ comment: '最小单笔数量', default: 0 })
  minQuantity: number;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    comment: '最大单笔金额',
    default: 0,
  })
  maxAmount: number;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    comment: '最小单笔金额',
    default: 0,
  })
  minAmount: number;

  @Column({ comment: '涉及产品种类数', default: 0 })
  productVarieties: number;

  @Column({ comment: '主要产品类别', nullable: true })
  mainCategory: string;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '主要产品类别占比(%)',
    default: 0,
  })
  mainCategoryRatio: number;

  @Column({ type: 'json', comment: '按小时分布统计', nullable: true })
  hourlyDistribution: {
    hour: number;
    orderCount: number;
    quantity: number;
    amount: number;
  }[];

  @Column({ type: 'json', comment: '产品分类统计', nullable: true })
  categoryStats: {
    categoryId: number;
    categoryName: string;
    quantity: number;
    amount: number;
    ratio: number;
  }[];

  @Column({ type: 'datetime', comment: '创建时间' })
  createdAt: Date;

  @Column({ type: 'datetime', comment: '最后更新时间' })
  lastUpdated: Date;

  @Column({
    comment: '数据状态: active-有效, inactive-无效',
    default: 'active',
  })
  status: string;

  @Column({ type: 'text', comment: '备注信息', nullable: true })
  remark: string;
}
