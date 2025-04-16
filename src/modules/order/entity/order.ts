import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 订单信息
 */
@Entity('order_order')
export class OrderOrderEntity extends BaseEntity {
  @Index()
  @Column({ comment: '订单号', length: 50 })
  orderNumber: string;

  @Index()
  @Column({ comment: '关联用户ID' })
  userId: number;

  @Index()
  @Column({ comment: '关联商品ID' })
  productId: number;

  @Column({ comment: '积分数量', type: 'int' })
  scoreCount: number;

  @Column({
    comment: '订单状态',
    dict: ['待支付', '已支付', '已发货', '已完成', '已取消'],
    default: 0,
  })
  orderStatus: number;

  @Column({ comment: '收货地址', length: 200 })
  address: string;

  @Column({ comment: '联系方式', length: 20 })
  contactNumber: string;
}
