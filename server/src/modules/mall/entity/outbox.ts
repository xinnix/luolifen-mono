import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 一物一码 → 美丽俱乐部事件发件箱（定制方案 §6.4 / 拆分方案 §5.4）。
 *
 * 业务事实与发件箱行同事务落库；定时任务投递到目标商城的事件入站端点。
 * eventId 全局唯一，供商城侧按事件 id 幂等接收；失败按固定退避表重试，
 * 达到阈值或非重试型 4xx 后进入死信，后台可手工重发。
 */
@Entity('open_notify_outbox')
@Index('idx_open_notify_outbox_event_id', ['eventId'], { unique: true })
@Index('idx_open_notify_outbox_status', ['status', 'nextRetryTime'])
@Index('idx_open_notify_outbox_type', ['type'])
@Index('idx_open_notify_outbox_dead_letter_time', ['deadLetterTime'])
export class OpenNotifyOutboxEntity extends BaseEntity {
  /** 全局唯一事件ID（调用方可传确定性键实现业务级幂等，缺省为 UUID） */
  @Column({ comment: '全局唯一事件ID', length: 64 })
  eventId: string;

  @Column({
    comment: '事件类型（OUTBOX_EVENT_TYPES，见开放通道契约）',
    length: 64,
  })
  type: string;

  @Column({ comment: '事件载荷(JSON)', type: 'json' })
  payload: Record<string, any>;

  /** 目标商城事件入站端点完整 URL；旧行可为空，派发器按 brandId 回退解析 */
  @Column({ comment: '目标商城事件接口', length: 512, nullable: true })
  target: string;

  /** HMAC 签名使用的目标商城凭据 AppId */
  @Column({
    comment: '目标商城凭据AppId（HMAC 签名用）',
    length: 64,
    nullable: true,
  })
  targetAppId: string;

  /** 0-待投递 1-已投递 2-死信 */
  @Column({ comment: '状态', dict: ['待投递', '已投递', '死信'], default: 0 })
  status: number;

  @Column({ comment: '已重试次数', default: 0 })
  retryCount: number;

  @Column({ comment: '下次投递时间', type: 'datetime', nullable: true })
  nextRetryTime: Date;

  @Column({ comment: '进入死信时间', type: 'datetime', nullable: true })
  deadLetterTime: Date;

  @Column({ comment: '最近一次投递错误', type: 'json', nullable: true })
  lastError: Record<string, any>;

  @Column({
    comment: '关联业务类型(transfer/return/warning 等)',
    length: 32,
    nullable: true,
  })
  relatedType: string;

  @Column({ comment: '关联业务ID', nullable: true })
  relatedId: number;
}
