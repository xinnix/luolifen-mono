import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 商品信息
 */
@Entity('goods_goods_info')
export class GoodsGoodsInfoEntity extends BaseEntity {
  @Index()
  @Column({ comment: '名称', length: 255 })
  name: string;

  @Column({ comment: '价格', type: 'decimal', precision: 10, scale: 2 })
  price: number;

  @Column({ comment: '积分值', type: 'int' })
  integral: number;

  @Column({ comment: '库存量', type: 'int' })
  stock: number;

  @Column({ comment: '描述', type: 'text', nullable: true })
  description: string;

  @Column({ comment: '主图', nullable: true })
  pic: string;

  @Column({
    comment: '支付方式',
    type: 'json',
    dict: ['积分兑换', '现金购买', '混合支付'],
  })
  payType: number[];

  @Column({ comment: '启用状态', dict: ['禁用', '启用'], default: 1 })
  status: number;
}
