import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../base/entity/base';

/**
 * 产品分类分布实体
 * 用于存储经销商产品分类分布的统计数据
 */
@Entity('datapanel_category_distribution')
@Index('idx_dealer_date', ['dealerId', 'dataDate'])
@Index('idx_category', ['categoryId'])
export class DatapanelCategoryDistributionEntity extends BaseEntity {
  @Column({ comment: '经销商ID' })
  dealerId: number;

  @Column({ comment: '经销商名称' })
  dealerName: string;

  @Column({ type: 'date', comment: '数据日期(YYYY-MM-DD)' })
  dataDate: string;

  @Column({ comment: '产品分类ID' })
  categoryId: number;

  @Column({ comment: '产品分类名称' })
  categoryName: string;

  @Column({ comment: '产品数量', default: 0 })
  productCount: number;

  @Column({ comment: '库存数量', default: 0 })
  stockQuantity: number;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    comment: '库存价值',
    default: 0,
  })
  stockValue: number;

  @Column({ comment: '销售数量', default: 0 })
  salesQuantity: number;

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
    precision: 5,
    scale: 2,
    comment: '库存占比(%)',
    default: 0,
  })
  stockRatio: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '销售占比(%)',
    default: 0,
  })
  salesRatio: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '库存周转率',
    default: 0,
    nullable: true,
  })
  turnoverRate: number;

  @Column({ comment: '排名', default: 0 })
  ranking: number;

  @Column({ comment: '是否为前三名', default: false })
  isTopThree: boolean;

  @Column({ comment: '是否归类为其他', default: false })
  isOthers: boolean;

  @Column({ type: 'json', comment: '产品明细', nullable: true })
  productDetails: {
    productId: number;
    productName: string;
    stockQuantity: number;
    salesQuantity: number;
    stockValue: number;
    salesAmount: number;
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
