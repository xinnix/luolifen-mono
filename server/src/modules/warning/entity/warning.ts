import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 库存预警
 */
// 预警统计按 状态+类型+经销商 维度计数（见 datapanel/platformDashboardService.getWarningStats）
@Entity('warning_warning')
@Index('idx_warning_status_type_dealer', ['status', 'warningType', 'dealerId'])
export class WarningWarningEntity extends BaseEntity {
  @Index()
  @Column({ comment: '经销商 id' })
  dealerId: number;

  @Column({ comment: '经销商名称', nullable: true })
  dealerName: string;

  @Column({
    comment:
      '报警类型 STOCK_LOW 库存低报警 STOCK_HIGH 库存高报警  CROSS_AREA 窜货预警 SLOW_MOVING 滞销预警',
    type: 'varchar',
  })
  warningType: string;

  @Column({
    comment: '预警等级 1 2 3',
    default: 3,
  })
  level: number;

  @Column({
    comment: '报警详情',
    nullable: true,
  })
  detail: string;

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

  @Column({ comment: '备注', nullable: true })
  remark: string;

  @Column({ comment: '元数据', type: 'simple-json', nullable: true })
  meta: any;
}
