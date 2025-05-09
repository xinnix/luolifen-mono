import { CoolController, BaseController } from '@cool-midway/core';
import { UserInfoEntity } from '../../entity/info';
import { Get, Inject, Query } from '@midwayjs/core';
import { UserAccountService } from '../../service/account';

/**
 * 用户信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserInfoEntity,
  pageQueryOp: {
    fieldEq: ['a.status', 'a.gender', 'a.loginType'],
    keyWordLikeFields: ['a.nickName', 'a.phone'],
  },
})
export class AppUserAccountController extends BaseController {
  @Inject()
  userAccountService: UserAccountService;

  @Get('/getAccountInfoByUserId')
  async getAccountInfoByUserId(
    @Query('userId') userId: number,
    @Query('appId') appId: string
  ) {
    return this.ok(
      await this.userAccountService.getAccountInfoByUserId(userId, appId)
    );
  }
}
