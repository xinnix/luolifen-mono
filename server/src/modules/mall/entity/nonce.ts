import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 签名防重放 nonce（MySQL 表唯一索引实现，多实例/重启安全；
 * 超过 10 分钟窗口的行由定时任务清理）
 */
@Entity('open_app_nonce')
@Index('idx_open_app_nonce_app_nonce', ['appId', 'nonce'], { unique: true })
export class OpenAppNonceEntity extends BaseEntity {
  @Column({ comment: '开放通道 AppId', length: 64 })
  appId: string;

  @Column({ comment: '请求随机串', length: 64 })
  nonce: string;
}
