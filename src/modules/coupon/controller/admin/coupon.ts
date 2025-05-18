import { CoolController, BaseController } from '@cool-midway/core';
import { CouponCouponEntity } from '../../entity/coupon';
import { CouponService } from '../../service/coupon';
import { Inject, Provide, Post, Body, Get, Query } from '@midwayjs/core';

/**
 * 优惠券管理后台接口
 */
@Provide()
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: CouponCouponEntity,
  service: CouponService,
})
export class AdminCouponController extends BaseController {
  @Inject()
  couponService: CouponService;

  /**
   * 发放优惠券给用户（虚拟物品兑换场景）
   */
  @Post('/assign')
  async assignCoupon(@Body() body) {
    const { userId, couponId } = body;
    return this.ok(
      await this.couponService.createAndAssignCouponToUser(userId, couponId)
    );
  }

  /**
   * 管理员核销用户优惠券
   */
  @Post('/verify')
  async verifyCoupon(@Body() body) {
    const { userCouponId, verifyCode } = body;
    return this.ok(
      await this.couponService.verifyCoupon(userCouponId, verifyCode)
    );
  }

  /**
   * 查询用户优惠券列表
   */
  @Get('/user-coupons')
  async getUserCoupons(@Query('userId') userId: number) {
    return this.ok(await this.couponService.getUserCoupons(userId));
  }
}
