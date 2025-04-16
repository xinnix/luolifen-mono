import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 库存预警
 */
@Entity('inventory_warning')
export class InventoryWarningEntity extends BaseEntity {
  @Index()
  @Column({ comment: '库存ID' })
  stockId: number;

  @Column({ comment: '预警阈值', type: 'int' })
  warningThreshold: number;

  @Column({ comment: '当前库存量', type: 'int' })
  currentStock: number;

  @Column({ comment: '状态 0-未处理 1-已处理', default: 0 })
  status: number;

  @Column({ comment: '触发时间', type: 'datetime' })
  triggerTime: Date;

  @Index()
  @Column({ comment: '处理人ID', nullable: true })
  handlerId: number;

  @Column({ comment: '处理人名称', nullable: true })
  handlerName: string;

  @Column({ comment: '处理时间', type: 'datetime', nullable: true })
  handleTime: Date;

  @Column({ comment: '产品名称', nullable: true })
  productName: string;

  @Column({ comment: '产品编号', nullable: true })
  productNo: string;

  @Column({ comment: '经销商名称', nullable: true })
  dealerName: string;

  @Column({ comment: '仓库名称', nullable: true })
  warehouseName: string;
}
