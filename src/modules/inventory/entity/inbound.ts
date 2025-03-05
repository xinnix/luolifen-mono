import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 入库单
 */
@Entity('inventory_inbound')
export class InventoryInboundEntity extends BaseEntity {
  @Index()
  @Column({ comment: '入库单号', length: 50 })
  inboundOrderNumber: string;

  @Column({ comment: '入库时间', type: 'datetime' })
  inboundTime: Date;

  @Column({ comment: '操作人ID' })
  operatorId: number;

  @Column({ comment: '仓库ID' })
  warehouseId: number;

  @Column({ comment: '备注', nullable: true, type: 'text' })
  remark: string;
}
