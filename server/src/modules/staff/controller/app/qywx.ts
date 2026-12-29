import {
  CoolController,
  BaseController,
  CoolCommException,
} from '@cool-midway/core';
import { Body, Inject, Post } from '@midwayjs/core';
import { StaffQywxService } from '../../service/qywx';
import { StaffStaffEntity } from '../../entity/staff';

/**
 * 员工端企业微信小程序会话刷新接口（/app/staff/qywx/session）。
 *
 * 走员工 token 鉴权（不加 IGNORE_TOKEN，由 app 中间件校验 AuthorizationStaff）：
 * wx.qy.login 拿到 code 后必须送服务端调用 code2Session 才真正完成登录流程，
 * 否则 openEnterpriseChat / getCurExternalContact 会报 no session or expired。
 * 本接口只刷新企微会话，不重签员工 token、不触发未绑定分支。
 */
@CoolController({ api: [], entity: StaffStaffEntity })
export class AppStaffQywxController extends BaseController {
  @Inject()
  ctx;

  @Inject()
  staffQywxService: StaffQywxService;

  @Post('/session', { summary: '刷新企业微信小程序会话' })
  async session(@Body() body) {
    // 仅员工 token（ctx.staff）可用；用户 token 不能刷新员工企微会话
    if (!this.ctx?.staff?.id) {
      throw new CoolCommException('登录失效~', 401);
    }
    const code = typeof body?.code === 'string' ? body.code : '';
    return this.ok(await this.staffQywxService.refreshSession(code));
  }
}
