import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 商城订单
 */
@Entity('points_order')
export class PointsOrderEntity extends BaseEntity {
  @Index()
  @Column({ comment: '用户ID' })
  userId: number;

  @Index()
  @Column({ comment: '商品ID' })
  productId: number;

  @Column({ comment: '下单时间', type: 'datetime' })
  orderTime: Date;

  @Column({ comment: '消耗积分' })
  pointsConsumption: number;

  @Column({
    comment: '订单状态',
    dict: ['待发货', '已发货', '已完成'],
    default: 0,
  })
  orderStatus: number;
}
