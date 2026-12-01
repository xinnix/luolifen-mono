import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 开放通道凭据（2026-11-30 拍板：独立凭据表，不用 brand_conf 加列——
 * 它的 appId/secret 字段已被小程序凭据占用）
 * 授权模型（2026-11-30 二次调整：多品牌 + 接口作用域，fail-closed）：
 * - brandIds：数据范围白名单（simple-array 数字串）；含 '*' = 全部品牌；空 = 不允许任何品牌
 * - scopes：可调用接口白名单（simple-array，如 'dict:read,code:claim'）；空 = 不允许任何接口
 */
@Entity('open_app_credential')
@Index('idx_open_app_credential_app_id', ['appId'], { unique: true })
export class OpenAppCredentialEntity extends BaseEntity {
  @Column({ type: 'simple-array', comment: '授权品牌ID集合（* = 全部品牌，空 = 无授权）' })
  brandIds: string[];

  @Column({
    type: 'simple-array',
    comment: '授权接口集合（dict:read/code:inspect/code:verify/code:claim，空 = 无授权）',
    nullable: true,
  })
  scopes: string[];

  @Index({ unique: true })
  @Column({ comment: '开放通道 AppId', length: 64 })
  appId: string;

  @Column({
    comment:
      '开放通道 AppSecret（HMAC 需原始值，明文存储；加密挂账随密钥治理）',
    length: 128,
  })
  appSecret: string;

  @Column({ comment: '状态', dict: ['禁用', '启用'], default: 1 })
  status: number;

  @Column({ comment: '备注（签发给哪个系统）', length: 255, nullable: true })
  remark: string;
}
