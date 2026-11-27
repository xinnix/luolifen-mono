import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 订单信息
 */
@Entity('order_goods')
export class OrderGoodsEntity extends BaseEntity {
  @Column({ comment: '订单ID' })
  orderId: number;

  @Column({ comment: '商品ID' })
  goodsId: number;

  @Column({ comment: '商品名称' })
  goodsName: string;

  @Column({ comment: '商品数量' })
  goodsCount: number;

  @Column({ comment: '商品单价' })
  goodsPrice: number;

  @Column({ comment: '商品总价' })
  goodsTotalPrice: number;

  @Column({ comment: '商品图片', nullable: true })
  goodsImage: string;

  @Column({ comment: '商品描述', nullable: true })
  goodsDescription: string;

  //商品快照
  @Column({ comment: '商品快照', type: 'text', nullable: true })
  goodsSnapshot: string;
}
