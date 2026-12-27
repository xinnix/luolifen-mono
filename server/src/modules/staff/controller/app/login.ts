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
import {
  QywxOAuthPageResult,
  StaffQywxOAuthService,
} from '../../service/qywx_oauth';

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
   * 企微 OAuth2 授权页发起（公开 H5，免 staff token，返回 HTML/302）
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Get('/qywx-oauth/start', { summary: '企业微信 OAuth2 授权页发起' })
  async qywxOAuthStart(@Query('bindToken') bindToken: string) {
    const result = await this.staffQywxOAuthService.start(
      typeof bindToken === 'string' ? bindToken : undefined
    );
    this.writeOAuthPage(result);
  }

  /**
   * 企微 OAuth2 授权回调（公开 H5，免 staff token，返回 HTML 结果页）
   */
  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Get('/qywx-oauth/callback', { summary: '企业微信 OAuth2 授权回调' })
  async qywxOAuthCallback(
    @Query('code') code: string,
    @Query('state') state: string
  ) {
    const result = await this.staffQywxOAuthService.callback(
      typeof code === 'string' ? code : undefined,
      typeof state === 'string' ? state : undefined
    );
    this.writeOAuthPage(result);
  }

  /** 授权页结果落 ctx：302 跳转或 HTML 页面（禁用缓存/不携带 Referer） */
  private writeOAuthPage(result: QywxOAuthPageResult) {
    this.ctx.set('Cache-Control', 'no-store');
    this.ctx.set('Referrer-Policy', 'no-referrer');
    if (result.location) {
      this.ctx.status = result.status || 302;
      this.ctx.redirect(result.location);
      return;
    }
    this.ctx.status = result.status || 200;
    this.ctx.type = 'text/html; charset=utf-8';
    this.ctx.body = result.html || '';
  }

  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/account', { summary: '账号密码登录（安卓 App）' })
  async account(@Body() body) {
    return this.ok(await this.staffLoginService.accountLogin(body));
  }

  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/refreshToken', { summary: '刷新token' })
  public async refreshToken(@Body('refreshToken') refreshToken) {
    return this.ok(await this.staffLoginService.refreshToken(refreshToken));
  }
}
