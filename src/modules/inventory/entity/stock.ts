import { BaseEntity } from '../../base/entity/base';
import { Column, Entity } from 'typeorm';

/**
 * 库存记录
 */
@Entity('inventory_stock')
export class InventoryStockEntity extends BaseEntity {
  @Column({ comment: '产品ID' })
  productId: number;

  @Column({ comment: '仓库ID' })
  warehouseId: number;

  @Column({ comment: '当前库存量', default: 0 })
  currentStockQuantity: number;

  @Column({ comment: '最低库存预警值', default: 0 })
  minimumStockWarningValue: number;
}
