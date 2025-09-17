import { CoolController, BaseController } from '@cool-midway/core';
import { Body, Inject, Post } from '@midwayjs/core';
import { UserExpertService } from '../../service/expert';
import { UserExpertEntity } from '../../entity/expert';
/**
 * 描述
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserExpertEntity,
  service: UserExpertService,
  pageQueryOp: {
    fieldEq: ['status', 'dealerId'],
    keyWordLikeFields: ['name', 'phone'],
  },
})
export class AppUserExpertController extends BaseController {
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
