import { CoolController, BaseController } from '@cool-midway/core';
import { CouponCouponEntity } from '../../entity/coupon';
import { CouponService } from '../../service/coupon';
import { Inject, Provide, Body, Get } from '@midwayjs/core';

/**
 * 用户端优惠券接口
 *
 * 存量券核销不再在这里暴露:旧 /verify 路由没有员工身份与门店校验,
 * 拆分方案 §5.5 收口后统一走员工路由 /app/staff/bx/coupon/verify
 * (门店柜台身份 + 行锁 + 审计)。userapp 待退役,不再保留无鉴权的验券入口。
 * 后台核销 /admin/coupon/coupon/verify 不受影响,admin 自有鉴权。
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
}
