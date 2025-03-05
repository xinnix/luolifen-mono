import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 出入库记录
 */
@Entity('product_inventory_log')
export class ProductInventoryLogEntity extends BaseEntity {
  @Index()
  @Column({ comment: '商品ID', type: 'int' })
  inventoryId: number;

  @Column({
    comment: '类型 0=入库，1=出库',
    dict: ['入库', '出库'],
    default: 0,
  })
  type: number;

  @Column({ comment: '数量', type: 'int', default: 0 })
  quantity: number;

  @Column({ comment: '操作日期', type: 'date', nullable: true })
  operateDate: Date;

  @Index()
  @Column({ comment: '经手人ID', type: 'int', nullable: true })
  operatorId: number;

  @Column({ comment: '备注', length: 255, nullable: true })
  remark: string;
}
