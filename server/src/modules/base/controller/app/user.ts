import { CoolController, BaseController } from '@cool-midway/core';
import { Provide, Inject, Post, Body } from '@midwayjs/core';
import { BaseSysUserService } from '../../service/sys/user';

@Provide()
@CoolController()
export class BaseAppUserController extends BaseController {
  @Inject()
  baseSysUserService: BaseSysUserService;

  @Post('/getAdminInfo', { summary: '获取管理员信息' })
  async getAdminInfo(@Body('adminId') adminId: number) {
    const user = await this.baseSysUserService.info(adminId);
    return this.ok(user);
  }
}
