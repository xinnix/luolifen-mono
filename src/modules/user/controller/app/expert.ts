import { CoolController, BaseController } from '@cool-midway/core';
import { Body, Inject, Post } from '@midwayjs/core';
import { UserExpertService } from '../../service/expert';

/**
 * 描述
 */
@CoolController()
export class ExpertController extends BaseController {
  @Inject()
  ctx;

  @Inject()
  userExpertService: UserExpertService;

  @Post('/register')
  async register(@Body() body: any) {
    const { appId, registerCode, realName } = body;
    const userId = this.ctx.user.id;
    const expert = await this.userExpertService.register(
      userId,
      appId,
      registerCode,
      realName
    );
    return this.ok(expert);
  }
}
