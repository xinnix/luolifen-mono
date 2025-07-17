import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 库存
 */
@Entity('inventory_stock')
export class InventoryStockEntity extends BaseEntity {
  @Index()
  @Column({ comment: '产品ID' })
  productId: number;

  @Index()
  @Column({ comment: '经销商ID' })
  dealerId: number;

  // @Column({ comment: '仓库ID',nullable: })
  // warehouseId: number;

  @Column({ comment: '累计产量', type: 'int', default: 0 })
  totalProductionQuantity: number;

  @Column({ comment: '当前库存量', type: 'int', default: 0 })
  currentStockQuantity: number;

  @Column({ comment: '最低库存预警值', type: 'int' })
  minimumStockWarningValue: number;

  @Column({ comment: '产品名称', nullable: true })
  productName: string;

  @Column({ comment: '产品编号', nullable: true })
  productNo: string;

  @Column({ comment: '经销商名称', nullable: true })
  dealerName: string;

  // @Column({ comment: '仓库名称', nullable: true })
  // warehouseName: string;
}
