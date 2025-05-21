import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 库存
 */
@Entity('inventory_adjust')
export class InventoryAdjustEntity extends BaseEntity {
  @Column({ comment: '产品ID' })
  productId: number;

  @Column({ comment: '经销商ID' })
  dealerId: number;

  @Column({ comment: '调整数量', type: 'int' })
  adjustQuantity: number;

  @Column({ comment: '调整原因', nullable: true })
  reason: string;

  @Column({ comment: '调整前库存量', type: 'int' })
  beforeStockQuantity: number;

  @Column({ comment: '调整后库存量', type: 'int' })
  afterStockQuantity: number;

  @Column({ comment: '操作人', type: 'int' })
  operatorId: number;

  @Column({ comment: '操作人名称' })
  operatorName: string;
}
