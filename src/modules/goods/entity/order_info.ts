import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 订单信息
 */
@Entity('goods_order_info')
export class GoodsOrderInfoEntity extends BaseEntity {
  @Index()
  @Column({ comment: '商品ID' })
  goodsId: number;

  @Index()
  @Column({ comment: '用户ID' })
  userId: number;

  @Column({
    comment: '支付方式',
    type: 'json',
    dict: ['积分兑换', '现金购买', '混合支付'],
  })
  payType: number[];

  @Column({ comment: '使用积分值', type: 'int', default: 0 })
  useIntegral: number;

  @Column({
    comment: '实付金额',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0.0,
  })
  realPrice: number;

  @Column({
    comment: '订单状态',
    dict: ['待支付', '已支付', '已发货', '已完成', '已取消'],
    default: 0,
  })
  orderStatus: number;

  @Column({ comment: '发货时间', type: 'varchar', nullable: true })
  deliveryTime: Date;

  @Column({ comment: '收货时间', type: 'varchar', nullable: true })
  receivingTime: Date;

  @Column({ comment: '物流单号', nullable: true })
  logisticsNumber: string;
}
