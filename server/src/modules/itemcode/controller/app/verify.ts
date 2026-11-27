import { CoolController, BaseController } from '@cool-midway/core';
import { ItemCodeVerifyFlowEntity } from '../../entity/verify_flow';
import { Body, Inject, Post } from '@midwayjs/core';
import { ItemcodeVerifyLogService } from '../../service/veritylog';
/**
 * 小程序验真入口。
 * 不再注册按码汇总表(item_code_verify_log,已停写归档)的实体 CRUD——
 * 原先 api 全开曾把 add/delete/update 暴露给消费者端,属越权隐患,现只留自定义 verifyCode
 */
@CoolController({
  api: [],
  entity: ItemCodeVerifyFlowEntity,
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
