import { CoolController, BaseController } from '@cool-midway/core';
import { ItemCodeVerifyLogEntity } from '../../entity/verifylog';
import { Body, Inject, Post } from '@midwayjs/core';
import { ItemcodeVerifyLogService } from '../../service/veritylog';
/**
 * 描述
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ItemCodeVerifyLogEntity,
})
export class AppItemcodeVerifyController extends BaseController {
  @Inject()
  itemcodeVerifyLogService: ItemcodeVerifyLogService;

  @Inject()
  ctx;

  @Post('/verifyCode')
  async verifyCode(@Body() body: any) {
    const { code, location } = body;
    const userId = this.ctx.user?.id || null;
    return this.ok(
      await this.itemcodeVerifyLogService.verifyCode(code, location, userId)
    );
  }
}
