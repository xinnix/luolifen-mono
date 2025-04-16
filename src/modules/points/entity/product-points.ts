import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 产品积分调整
 */
@Entity('points_product_points')
export class PointsProductPointsEntity extends BaseEntity {
  @Index()
  @Column({ comment: '关联活动ID' })
  activityId: number;

  @Index()
  @Column({ comment: '产品ID' })
  productId: number;

  @Column({ comment: '调整后积分值' })
  pointsValue: number;

  @Column({ comment: '生效状态', dict: ['未生效', '已生效'], default: 0 })
  effectStatus: number;
}
