import {
  CoolController,
  BaseController,
  CoolUrlTag,
  TagTypes,
  CoolTag,
} from '@cool-midway/core';
import { Body, Get, Inject, Post, Query } from '@midwayjs/core';
import { Context } from '@midwayjs/koa';
import { StaffLoginService } from '../../service/login';
import { QYWX_NOT_BOUND, StaffQywxService } from '../../service/qywx';
import { StaffQywxOAuthService } from '../../service/qywx_oauth';

/**
 * 登录
 */
@CoolUrlTag()
@CoolController()
export class AppStaffLoginController extends BaseController {
  @Inject()
  staffLoginService: StaffLoginService;

  @Inject()
  staffQywxService: StaffQywxService;

  @Inject()
  staffQywxOAuthService: StaffQywxOAuthService;

  @Inject()
  ctx: Context;

  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/mini', { summary: '小程序登录' })
  async mini(@Body() body) {
    const {
      code,
      encryptedData,
      iv,
      phoneCode,
      signature,
      qywxCode,
      qywxBindToken,
    } = body;
    return this.ok(
      await this.staffLoginService.mini({
        code,
        encryptedData,
        iv,
        phoneCode,
        signature,
        qywxCode,
        qywxBindToken,
      })
    );
  }

  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/qywx', { summary: '企业微信登录' })
  async qywx(@Body() body) {
    const result: any = await this.staffLoginService.qywxLogin({
      code: body?.code,
      wxCode: body?.wxCode,
    });
    if (result?.code === QYWX_NOT_BOUND) {
      // 保持 HTTP 200 + 业务码 QYWX_NOT_BOUND 约定；附带短时 bindToken 供后续
      // 微信/账号登录携带完成绑定、oauthEnabled 供员工端判断是否展示授权入口
      const failBody: any = this.fail(result.message, QYWX_NOT_BOUND as any);
      const data: any = {};
      if (result.bindToken) {
        data.bindToken = result.bindToken;
      }
      data.oauthEnabled = this.staffQywxService.isWecomOAuthEnabled();
      failBody.data = data;
      return failBody;
    }
    return this.ok(result);
  }

  /**
   * 企微 OAuth2 授权页发起（公开 H5，免 staff token；直写 302 或 HTML）
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Get('/qywx-oauth/start', { summary: '企业微信 OAuth2 授权页发起' })
  async qywxOAuthStart() {
    await this.staffQywxOAuthService.handleStart(this.ctx);
  }

  /**
   * 企微 OAuth2 授权回调（公开 H5，免 staff token；直写 HTML 结果页）
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Get('/qywx-oauth/callback', { summary: '企业微信 OAuth2 授权回调' })
  async qywxOAuthCallback(
    @Query('code') code: string,
    @Query('state') state: string
  ) {
    await this.staffQywxOAuthService.handleCallback(
      this.ctx,
      typeof code === 'string' ? code : undefined,
      typeof state === 'string' ? state : undefined
    );
  }

  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/account', { summary: '账号密码登录（安卓 App）' })
  async account(@Body() body) {
    return this.ok(await this.staffLoginService.accountLogin(body));
  }

  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/sms/send', { summary: '发送员工端登录短信验证码' })
  async send(@Body() body) {
    return this.ok(
      await this.staffLoginService.sendLoginSms(body?.phone, this.ctx.ip)
    );
  }

  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/sms', { summary: '员工端短信验证码登录' })
  async sms(@Body() body) {
    return this.ok(
      await this.staffLoginService.smsLogin({
        phone: body?.phone,
        code: body?.code,
        qywxCode: body?.qywxCode,
        qywxBindToken: body?.qywxBindToken,
      })
    );
  }

  /**
   * 修改密码（需员工 token；账号登录 mustChangePassword=1 强制改密用）
   */
  @Post('/changePassword', { summary: '修改密码（强制改密）' })
  async changePassword(@Body() body) {
    return this.ok(
      await this.staffLoginService.changePassword({
        oldPassword: body?.oldPassword,
        newPassword: body?.newPassword,
      })
    );
  }

  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/refreshToken', { summary: '刷新token' })
  public async refreshToken(@Body('refreshToken') refreshToken) {
    return this.ok(await this.staffLoginService.refreshToken(refreshToken));
  }
}
