import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 出库明细
 */
@Entity('inventory_outbound_detail')
export class InventoryOutboundDetailEntity extends BaseEntity {
  @Column({ comment: '出库单ID' })
  outboundId: number;

  @Column({ comment: '产品ID' })
  productId: number;

  @Index({ unique: true })
  @Column({ comment: '一物一码标签', length: 100 })
  uniqueCodeLabel: string;

  @Column({ comment: '出库数量', default: 1 })
  outboundQuantity: number;
}
