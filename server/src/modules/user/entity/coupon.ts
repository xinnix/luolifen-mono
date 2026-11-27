import { BaseEntity } from '../../base/entity/base';
import { Entity, Column, Index } from 'typeorm';

/**
 * 用户优惠券实体
 */
@Entity('user_coupon')
export class UserCouponEntity extends BaseEntity {
  @Index()
  @Column({ comment: '用户ID' })
  userId: number;

  @Index()
  @Column({ comment: '优惠券ID' })
  couponId: number;

  @Column({ comment: '领取时间', type: 'datetime' })
  receivedAt: Date;

  @Column({ comment: '核销时间', type: 'datetime', nullable: true })
  usedAt: Date;

  @Column({ comment: '状态', dict: ['未使用', '已使用', '已过期'], default: 0 })
  status: number;

  @Column({ comment: '门店核销码', nullable: true })
  verifyCode: string;
}
