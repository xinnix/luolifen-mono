import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 积分记录
 */
@Entity('points_record')
export class PointsRecordEntity extends BaseEntity {
  @Index()
  @Column({ comment: '用户ID' })
  userId: number;

  @Column({ comment: '一物一码' })
  code: string;

  @Column({ comment: '产品ID' })
  productId: number;

  @Column({ comment: '扫码时间', type: 'datetime' })
  firstScanTime: Date;

  @Column({ comment: '扫码次数', default: 0 })
  scanCount: number;

  @Column({ comment: '销售扫码时间', type: 'datetime' })
  markSaleTime: Date;

  @Column({ comment: '用户兑换时间', type: 'datetime' })
  userExchangeTime: Date;

  @Column({ comment: '销售积分' })
  salerPoint: number;

  @Column({ comment: '用户积分' })
  userPoint: number;

  @Column({ comment: '状态 0:未积分 1:已兑换', default: 0 })
  status: number;
}
