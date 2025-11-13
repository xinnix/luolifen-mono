import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 库存
 */
@Entity('goods_stock')
export class GoodsStockEntity extends BaseEntity {
  @Index()
  @Column({ comment: '产品ID' })
  goodsId: number;

  @Column({ comment: '累计存量', type: 'int', default: 0 })
  totalStockQuantity: number;

  @Column({ comment: '当前库存量', type: 'int', default: 0 })
  currentStockQuantity: number;
}
