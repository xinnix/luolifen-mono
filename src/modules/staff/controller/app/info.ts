import { CoolController, BaseController, CoolCommException } from '@cool-midway/core';
import { Body, Get, Inject, Post, Query } from '@midwayjs/core';
import { StaffStaffService } from '../../service/info';
import { StaffStaffEntity } from '../../entity/staff';

/**
 * 用户信息
 */
@CoolController({
  api: [],
  entity: StaffStaffEntity,
})
export class AppStaffInfoController extends BaseController {
  @Inject()
  ctx;

  @Inject()
  staffStaffService: StaffStaffService;

  @Get('/person', { summary: '获取用户信息' })
  async person() {
    // 请求可能携带用户 token（非员工 token），此时 ctx.staff 为空，避免读取 id 崩溃
    if (!this.ctx.staff) {
      throw new CoolCommException('登录失效~', 401);
    }
    return this.ok(await this.staffStaffService.person(this.ctx.staff.id));
  }

  @Post('/updatePerson', { summary: '更新用户信息' })
  async updatePerson(@Body() body) {
    return this.ok(
      await this.staffStaffService.updatePerson(this.ctx.staff.id, body)
    );
  }

  @Post('/logoff', { summary: '注销' })
  async logoff() {
    await this.staffStaffService.logoff(this.ctx.staff.id);
    return this.ok();
  }

  @Post('/bindPhone', { summary: '绑定小程序手机号' })
  async bindPhone(@Body() body) {
    const { code } = body;
    return this.ok(
      await this.staffStaffService.bindPhone(this.ctx.staff.id, code)
    );
  }

  @Post('/listBindAdmins', { summary: '查询手机号可关联的管理员账号列表' })
  async listBindAdmins() {
    return this.ok(await this.staffStaffService.listBindAdmins(this.ctx.staff.id));
  }

  @Post('/bindAdmin', { summary: '关联管理员账户' })
  async bindAdmin(@Body() body) {
    // 同手机号存在多个门店账号时，由用户选择 adminId 指定关联
    return this.ok(
      await this.staffStaffService.bindAdmin(this.ctx.staff.id, body?.adminId)
    );
  }
}
