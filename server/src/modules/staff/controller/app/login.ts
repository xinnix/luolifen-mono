import {
  CoolController,
  BaseController,
  CoolUrlTag,
  TagTypes,
  CoolTag,
} from '@cool-midway/core';
import { Body, Inject, Post } from '@midwayjs/core';
import { StaffLoginService } from '../../service/login';
import { QYWX_NOT_BOUND, StaffQywxService } from '../../service/qywx';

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
