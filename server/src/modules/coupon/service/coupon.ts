import { Provide, Inject } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { CouponCouponEntity } from '../entity/coupon';
import { UserCouponEntity } from '../../user/entity/coupon';

/**
 * 优惠券服务
 */
@Provide()
export class CouponService extends BaseService {
  @InjectEntityModel(CouponCouponEntity)
  couponEntity: Repository<CouponCouponEntity>;

  @InjectEntityModel(UserCouponEntity)
  userCouponEntity: Repository<UserCouponEntity>;

  /**
   * 虚拟物品兑换时发放优惠券
   */
  async createAndAssignCouponToUser(userId: number, couponId: number) {
    // 检查优惠券是否存在且启用
    const coupon = await this.couponEntity.findOneBy({
      id: couponId,
      status: 1,
    });
    if (!coupon) throw new Error('优惠券不存在或未启用');
    // 创建用户优惠券
    const userCoupon = this.userCouponEntity.create({
      userId,
      couponId,
      receivedAt: new Date(),
      status: 0, // 未使用
      verifyCode: this.generateVerifyCode(),
    });
    await this.userCouponEntity.save(userCoupon);
    return userCoupon;
  }

  /**
   * 用户到店核销优惠券
   */
  async verifyCoupon(userCouponId: number, verifyCode: string) {
    const userCoupon = await this.userCouponEntity.findOneBy({
      id: userCouponId,
    });
    if (!userCoupon) throw new Error('用户优惠券不存在');
    if (userCoupon.status !== 0) throw new Error('优惠券已使用或已过期');
    if (userCoupon.verifyCode !== verifyCode) throw new Error('核销码错误');
    userCoupon.status = 1; // 已使用
    userCoupon.usedAt = new Date();
    await this.userCouponEntity.save(userCoupon);
    return userCoupon;
  }

  /**
   * 查询用户优惠券列表
   */
  async getUserCoupons(userId: number) {
    return this.userCouponEntity.find({ where: { userId } });
  }

  /**
   * 生成核销码
   */
  generateVerifyCode(): string {
    return Math.random().toString(36).slice(-6).toUpperCase();
  }
}
