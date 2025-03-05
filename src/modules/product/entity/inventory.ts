import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 库存信息
 */
@Entity('product_inventory')
export class ProductInventoryEntity extends BaseEntity {
  @Index()
  @Column({ comment: '名称', length: 50 })
  name: string;

  @Column({ comment: '规格', length: 50, nullable: true })
  specification: string;

  @Column({ comment: '数量', type: 'int', default: 0 })
  quantity: number;

  @Column({ comment: '单位', length: 20, nullable: true })
  unit: string;

  @Column({
    comment: '成本价',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
  })
  costPrice: number;

  @Column({
    comment: '销售价',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
  })
  sellingPrice: number;

  @Column({ comment: '入库日期', type: 'date', nullable: true })
  stockInDate: Date;

  @Column({ comment: '供应商', length: 50, nullable: true })
  supplier: string;

  @Column({ comment: '存放位置', length: 50, nullable: true })
  location: string;

  @Column({ comment: '最低库存量', type: 'int', default: 0 })
  minStockQuantity: number;
}
