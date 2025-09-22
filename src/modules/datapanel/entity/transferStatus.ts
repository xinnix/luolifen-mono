import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '../../base/entity/base';

/**
 * 转运状态实体
 * 用于存储经销商转运状态的详细数据
 */
@Entity('datapanel_transfer_status')
@Index('idx_dealer_date', ['dealerId', 'dataDate'])
@Index('idx_transfer_type', ['transferType'])
@Index('idx_status', ['status'])
export class DatapanelTransferStatusEntity extends BaseEntity {
  @Column({ comment: '经销商ID' })
  dealerId: number;

  @Column({ comment: '经销商名称' })
  dealerName: string;

  @Column({ type: 'date', comment: '数据日期(YYYY-MM-DD)' })
  dataDate: string;

  @Column({
    comment: '转运类型: normal-正常转运, return-退货转运, emergency-紧急转运',
  })
  transferType: string;

  @Column({ comment: '转运单号' })
  transferOrderId: string;

  @Column({ comment: '来源经销商ID', nullable: true })
  fromDealerId: number;

  @Column({ comment: '来源经销商名称', nullable: true })
  fromDealerName: string;

  @Column({ comment: '目标经销商ID', nullable: true })
  toDealerId: number;

  @Column({ comment: '目标经销商名称', nullable: true })
  toDealerName: string;

  @Column({ comment: '产品数量', default: 0 })
  productQuantity: number;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    comment: '转运价值',
    default: 0,
  })
  transferValue: number;

  @Column({
    comment:
      '转运状态: pending-待发货, shipped-已发货, in_transit-运输中, arrived-已到达, completed-已完成, cancelled-已取消',
  })
  status: string;

  @Column({ type: 'datetime', comment: '发货时间', nullable: true })
  shipDate: Date;

  @Column({ type: 'datetime', comment: '预计到达时间', nullable: true })
  estimatedArrival: Date;

  @Column({ type: 'datetime', comment: '实际到达时间', nullable: true })
  actualArrival: Date;

  @Column({ comment: '运输天数', default: 0 })
  transitDays: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    comment: '运输时长(小时)',
    default: 0,
  })
  transitHours: number;

  @Column({ comment: '是否延迟', default: false })
  isDelayed: boolean;

  @Column({ comment: '延迟天数', default: 0 })
  delayDays: number;

  @Column({ comment: '承运商' })
  carrier: string;

  @Column({ comment: '运单号', nullable: true })
  trackingNumber: string;

  @Column({
    comment: '优先级: high-高, normal-普通, low-低',
    default: 'normal',
  })
  priority: string;

  @Column({ type: 'json', comment: '产品明细', nullable: true })
  productDetails: {
    productId: number;
    productName: string;
    quantity: number;
    unitPrice: number;
  }[];

  @Column({ type: 'text', comment: '备注信息', nullable: true })
  remark: string;

  @Column({ type: 'datetime', comment: '创建时间' })
  createdAt: Date;

  @Column({ type: 'datetime', comment: '最后更新时间' })
  lastUpdated: Date;
}
