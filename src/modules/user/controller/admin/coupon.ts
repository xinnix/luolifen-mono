import { CoolController, BaseController } from '@cool-midway/core';
import { UserCouponEntity } from '../../entity/coupon';

/**
 * 用户-优惠券
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserCouponEntity,
})
export class AdminUserCouponController extends BaseController {}
