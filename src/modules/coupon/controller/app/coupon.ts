import { CoolController, BaseController } from '@cool-midway/core';
import { CouponCouponEntity } from '../../entity/coupon';
import { CouponService } from '../../service/coupon';
import { Inject, Provide, Post, Body, Get } from '@midwayjs/core';

/**
 * 用户端优惠券接口
 */
@Provide()
@CoolController({
  api: [],
  entity: CouponCouponEntity,
  service: CouponService,
})
export class AppCouponController extends BaseController {
  @Inject()
  couponService: CouponService;

  /**
   * 用户查询自己优惠券列表
   */
  @Get('/my')
  async myCoupons(@Body() body) {
    // 假设已通过中间件获取 userId
    const userId = body.userId;
    return this.ok(await this.couponService.getUserCoupons(userId));
  }

  /**
   * 用户到店核销优惠券
   */
  @Post('/verify')
  async verifyCoupon(@Body() body) {
    const { userCouponId, verifyCode } = body;
    return this.ok(
      await this.couponService.verifyCoupon(userCouponId, verifyCode)
    );
  }
}
