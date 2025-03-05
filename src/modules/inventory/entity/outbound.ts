import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 出库单
 */
@Entity('inventory_outbound')
export class InventoryOutboundEntity extends BaseEntity {
  @Index()
  @Column({ comment: '出库单号', length: 50 })
  outboundOrderNumber: string;

  @Column({ comment: '出库时间', type: 'datetime' })
  outboundTime: Date;

  @Column({ comment: '操作人ID' })
  operatorId: number;

  @Column({ comment: '仓库ID' })
  warehouseId: number;

  @Column({ comment: '领用人ID' })
  recipientId: number;

  @Column({ comment: '备注', nullable: true, type: 'text' })
  remark: string;
}
