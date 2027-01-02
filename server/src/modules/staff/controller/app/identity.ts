import {
  CoolController,
  BaseController,
  CoolCommException,
} from '@cool-midway/core';
import { Get, Inject } from '@midwayjs/core';
import { StaffIdentityService } from '../../service/identity';
import { StaffStaffEntity } from '../../entity/staff';

/**
 * 员工身份列表（当前登录员工名下可切换的 staff_staff 行，只读）
 *
 * 走员工 token 鉴权（不加 IGNORE_TOKEN，由 app 中间件校验 AuthorizationStaff）。
 */
@CoolController({ api: [], entity: StaffStaffEntity })
export class AppStaffIdentityController extends BaseController {
  @Inject()
  ctx;

  @Inject()
  staffIdentityService: StaffIdentityService;

  @Get('/list', { summary: '当前登录员工名下可切换的员工身份列表' })
  async list() {
    if (!this.ctx?.staff?.id) {
      throw new CoolCommException('登录失效~', 401);
    }
    const currentIdentityId =
      this.ctx.staff.identityId != null
        ? Number(this.ctx.staff.identityId)
        : null;
    return this.ok({
      list: await this.staffIdentityService.listByStaffUserId(
        Number(this.ctx.staff.id),
        currentIdentityId
      ),
    });
  }
}
