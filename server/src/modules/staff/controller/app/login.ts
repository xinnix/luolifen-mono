import {
  CoolController,
  BaseController,
  CoolUrlTag,
  TagTypes,
  CoolTag,
} from '@cool-midway/core';
import { Body, Inject, Post } from '@midwayjs/core';
import { StaffLoginService } from '../../service/login';
import { QYWX_NOT_BOUND } from '../../service/qywx';

/**
 * 登录
 */
@CoolUrlTag()
@CoolController()
export class AppStaffLoginController extends BaseController {
  @Inject()
  staffLoginService: StaffLoginService;

  @CoolTag(TagTypes.IGNORE_TOKEN)
  @Post('/mini', { summary: '小程序登录' })
  async mini(@Body() body) {
    const { code, encryptedData, iv, phoneCode, signature, qywxCode } = body;
    return this.ok(
      await this.staffLoginService.mini({
        code,
        encryptedData,
        iv,
        phoneCode,
        signature,
        qywxCode,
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
      return this.fail(result.message, QYWX_NOT_BOUND as any);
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
