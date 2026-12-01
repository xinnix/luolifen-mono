import { BaseEntity } from '../../base/entity/base';
import { Column, Entity, Index } from 'typeorm';

/**
 * 码核销流水（定制方案 §6.3：每次核销一行，复售后重领会新增一行）
 * 渠道区分商城核销与会员端扫码领分；退货撤销（置 REVOKED + 通知商城）另行提案
 */
@Entity('item_code_claim')
@Index('idx_item_code_claim_claim_id', ['claimId'], { unique: true })
@Index('idx_item_code_claim_claim_request_id', ['claimRequestId'], {
  unique: true,
})
@Index('idx_item_code_claim_code_status', ['codeValue', 'status'])
@Index('idx_item_code_claim_brand_id', ['brandId'])
export class ItemCodeClaimEntity extends BaseEntity {
  @Index({ unique: true })
  @Column({ comment: '核销单号（对外返回的 claimId）', length: 64 })
  claimId: string;

  @Index()
  @Column({ comment: '码值（解密后的产品码）', length: 255 })
  codeValue: string;

  @Column({
    comment: '核销渠道 mall-商城 member-会员端',
    dict: ['mall', 'member'],
    default: 'mall',
  })
  channel: string;

  // 幂等键：商城生成的 uuid；会员端路径不产生该键，留 NULL（唯一索引允许多个 NULL）
  @Index({ unique: true })
  @Column({
    comment: '幂等键（商城 claimRequestId，重试复用）',
    length: 64,
    nullable: true,
  })
  claimRequestId: string;

  @Column({
    comment: '会员标识（商城用户不透明 id；会员端渠道存本地 userId 字符串）',
    length: 64,
    nullable: true,
  })
  memberRef: string;

  @Column({ comment: '手机号', length: 20, nullable: true })
  phone: string;

  @Column({ comment: '当时入账积分（购买积分）' })
  points: number;

  @Column({
    comment: '状态 CLAIMED-已核销 REVOKED-已撤销（退货回收）',
    dict: ['CLAIMED', 'REVOKED'],
    default: 'CLAIMED',
  })
  status: string;

  @Index()
  @Column({ comment: '品牌ID' })
  brandId: number;

  // 码关联产品ID（2026-12-01 契约补字段：claim / claim.get 响应带给商城，商城按它算积分）
  @Column({ comment: '码关联产品ID（可空：会员端老路径未回填）', nullable: true })
  productId: number;

  // 应发美容师销售积分凭证（电商产品随核销结果带回商城入账，一物一码只留凭证）：
  // { expertExternalId, phone, amount, voucherId }；幂等重试返回同一凭证
  @Column({
    type: 'simple-json',
    comment: '应发美容师销售积分凭证（可空）',
    nullable: true,
  })
  expertBonus: {
    expertExternalId: number;
    phone: string;
    amount: number;
    voucherId: string;
  } | null;

  @Column({ comment: '撤销时间（退货回收时写入）', nullable: true })
  revokedAt: Date;

  @Column({ comment: '撤销原因', length: 255, nullable: true })
  revokeReason: string;
}
