import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 库存
 */
@Entity('goods_stock_record')
export class GoodsStockRecordEntity extends BaseEntity {
  @Index()
  @Column({ comment: '产品ID' })
  goodsId: number;

  @Column({ comment: '变动数量', type: 'int' })
  changeQuantity: number;

  @Column({ comment: '变动类型 1:入库 2:出库' })
  changeType: 'increase' | 'decrease';

  @Column({ comment: '变动原因', nullable: true })
  reason: string;

  @Column({ comment: '变动前库存量', type: 'int' })
  beforeStockQuantity: number;

  @Column({ comment: '变动后库存量', type: 'int' })
  afterStockQuantity: number;

  @Column({ comment: '操作人ID', type: 'int', nullable: true })
  operatorId: number;

  @Column({ comment: '操作人名称', nullable: true })
  operatorName: string;
}
