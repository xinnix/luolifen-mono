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

  // 核销审计列：仅记录是哪位员工、哪家门店核销，迁移时可空，不参与业务比对。
  @Column({ comment: '核销员工ID(staff_staff.id，审计用)', nullable: true })
  verifyStaffId: number;

  @Column({ comment: '核销门店ID(dealer_dealer.id，审计用)', nullable: true })
  verifyDealerId: number;
}
