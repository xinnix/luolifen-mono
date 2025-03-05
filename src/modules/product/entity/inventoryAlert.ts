import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 库存预警设置
 */
@Entity('product_inventory_alert')
export class ProductInventoryAlertEntity extends BaseEntity {
  @Index()
  @Column({ comment: '商品ID', type: 'int' })
  inventoryId: number;

  @Column({ comment: '预警数量', type: 'int', default: 0 })
  alertQuantity: number;
}
