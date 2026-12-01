import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 一物一码 → 商城事件发件箱(拆分方案 §5.5)
 *
 * 业务事实与发件箱行同事务落库,定时任务投递到目标商城;
 * 指数退避重试 7 次后进死信,eventId 全局唯一做幂等。
 */
@Entity('mall_event_outbox')
@Index('idx_mall_event_outbox_event_id', ['eventId'], { unique: true })
@Index('idx_mall_event_outbox_status', ['status', 'nextRetryTime'])
export class MallEventOutboxEntity extends BaseEntity {
  /** 全局唯一事件ID(调用方可传确定性键实现业务级幂等,缺省为 UUID) */
  @Column({ comment: '全局唯一事件ID', length: 64 })
  eventId: string;

  @Index()
  @Column({
    comment: '事件类型(transfer.dispatched 等,见契约 OUTBOX_EVENT_TYPES)',
    length: 64,
  })
  type: string;

  @Column({ comment: '事件载荷(JSON)', type: 'json' })
  payload: Record<string, any>;

  @Column({ comment: '目标商城凭据AppId', length: 64 })
  targetAppId: string;

  /** 0-待投递 1-已投递 2-死信 */
  @Column({ comment: '状态', dict: ['待投递', '已投递', '死信'], default: 0 })
  status: number;

  @Column({ comment: '已重试次数', default: 0 })
  retryCount: number;

  @Column({ comment: '下次投递时间', type: 'datetime', nullable: true })
  nextRetryTime: Date;

  @Column({ comment: '最近一次投递错误', type: 'json', nullable: true })
  lastError: Record<string, any>;

  @Column({
    comment: '关联业务类型(transfer/return/stock 等)',
    length: 32,
    nullable: true,
  })
  relatedType: string;

  @Column({ comment: '关联业务ID', nullable: true })
  relatedId: number;
}
