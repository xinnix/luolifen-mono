import { Body, Inject, Post } from '@midwayjs/core';
import {
  CoolController,
  BaseController,
  CoolUrlTag,
  CoolTag,
  TagTypes,
} from '@cool-midway/core';
import { Context } from '@midwayjs/koa';
import { BaseSysLoginService } from '../../service/sys/login';

/**
 * 后台短信验证码登录（公开接口，无需 token）
 */
@CoolController({ description: '短信登录' })
@CoolUrlTag()
export class BaseLoginController extends BaseController {
  @Inject()
  baseSysLoginService: BaseSysLoginService;

  @Inject()
  ctx: Context;

  /**
   * 发送登录短信验证码
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/sms/send', { summary: '发送登录短信验证码' })
  async send(@Body() body) {
    return this.ok(
      await this.baseSysLoginService.sendLoginSms(body?.phone, this.ctx.ip)
    );
  }

  /**
   * 短信验证码登录
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/sms', { summary: '短信验证码登录' })
  async sms(@Body() body) {
    return this.ok(
      await this.baseSysLoginService.smsLogin(body?.phone, body?.code)
    );
  }
}
