import { Provide, Inject } from '@midwayjs/core';
import { BaseService, CoolTransaction } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, QueryRunner } from 'typeorm';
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
   *
   * 存量券语义不变（核销码、未使用 → 已使用）。员工身份与门店校验由调用方（员工路由）完成；
   * 这里用行锁串行化同一张券的并发核销，锁内复查状态，后到者拿到「已使用」而不是重复核销。
   * 核销员工与门店写入审计列（verifyStaffId / verifyDealerId），不参与业务比对。
   */
  @CoolTransaction({ isolation: 'SERIALIZABLE' })
  async verifyCoupon(
    userCouponId: number,
    verifyCode: string,
    audit?: { staffId: number; dealerId: number },
    queryRunner?: QueryRunner
  ) {
    // CoolTransaction 总是把 queryRunner 追加在最后一个实参位；
    // 旧调用方只传两个参数时 audit 位会收到 runner，这里用类型守卫区分，避免误当审计身份写库。
    const runner =
      queryRunner ??
      (audit && 'manager' in (audit as any) ? (audit as any) : undefined);
    const auditInfo =
      audit && !('manager' in (audit as any)) ? audit : undefined;
    const manager = runner ? runner.manager : this.userCouponEntity.manager;
    // 行锁读取：锁住券行后再做状态与核销码检查，结论对并发核销保持有效
    const userCoupon = await manager.findOne(UserCouponEntity, {
      where: { id: userCouponId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!userCoupon) throw new Error('用户优惠券不存在');
    if (userCoupon.status !== 0) throw new Error('优惠券已使用或已过期');
    if (userCoupon.verifyCode !== verifyCode) throw new Error('核销码错误');
    userCoupon.status = 1; // 已使用
    userCoupon.usedAt = new Date();
    if (auditInfo) {
      userCoupon.verifyStaffId = auditInfo.staffId;
      userCoupon.verifyDealerId = auditInfo.dealerId;
    }
    await manager.save(UserCouponEntity, userCoupon);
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
