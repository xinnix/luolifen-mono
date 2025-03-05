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

  @Column({ comment: '扫码时间', type: 'datetime' })
  scanTime: Date;

  @Column({ comment: '积分变动值' })
  pointsChange: number;

  @Index()
  @Column({ comment: '产品ID' })
  productId: number;
}
