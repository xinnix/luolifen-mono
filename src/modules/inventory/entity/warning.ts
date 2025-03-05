import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 库存预警信息
 */
@Entity('inventory_warning')
export class InventoryWarningEntity extends BaseEntity {
  @Index()
  @Column({ comment: '库存ID' })
  inventoryId: number;

  @Column({ comment: '预警阈值' })
  warningThreshold: number;

  @Column({ comment: '当前库存量' })
  currentStock: number;

  @Column({ comment: '状态', dict: ['未处理', '已处理'], default: 0 })
  status: number;

  @Column({ comment: '触发时间', type: 'datetime' })
  triggerTime: Date;

  @Column({ comment: '处理人', nullable: true })
  handlerId: number;

  @Column({ comment: '处理时间', type: 'datetime', nullable: true })
  handleTime: Date;
}
