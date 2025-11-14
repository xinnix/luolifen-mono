import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 购物车
 */
@Entity('goods_shopping_cart')
export class GoodsShoppingCartEntity extends BaseEntity {
  @Index()
  @Column({ comment: '用户ID' })
  userId: number;

  @Index()
  @Column({ comment: '商品ID' })
  goodsId: number;

  @Column({ comment: '购买数量', type: 'int', default: 1 })
  quantity: number;

  @Column({ comment: '备注', type: 'text', nullable: true })
  remark: string;
}
