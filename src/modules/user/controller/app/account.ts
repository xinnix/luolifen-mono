import { CoolController, BaseController } from '@cool-midway/core';
import { UserAccountEntity } from '../../entity/account';
import { Body, Get, Inject, Post, Query } from '@midwayjs/core';
import { UserAccountService } from '../../service/account';

/**
 * 用户信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserAccountEntity,
  pageQueryOp: {
    fieldEq: ['a.status', 'a.gender', 'a.loginType'],
    keyWordLikeFields: ['a.nickName', 'a.phone'],
  },
})
export class AppUserAccountController extends BaseController {
  @Inject()
  ctx;
  @Inject()
  userAccountService: UserAccountService;

  @Get('/getAccountInfoByUserId')
  async getAccountInfoByUserId(
    @Query('userId') userId: number,
    @Query('brandId') brandId: number
  ) {
    return this.ok(
      await this.userAccountService.getAccountInfoByUserId(userId, brandId)
    );
  }

  @Get('/listByUserId')
  async listByUserId(@Query('userId') userId: number) {
    return this.ok(
      await this.userAccountService.getAccountListByUserId(userId)
    );
  }

  @Post('/addUserPointsByCode')
  async addUserPointsByCode(@Body() body) {
    const { code } = body;
    const userId = this.ctx.user.id;
    return this.ok(
      await this.userAccountService.addUserPointsByCode(userId, code)
    );
  }

  @Post('/addSalerPointsByCode')
  async addSalerPointsByCode(@Body() body) {
    const { appId, code } = body;
    const userId = this.ctx.user.id;
    return this.ok(
      await this.userAccountService.addSalerPointsByCode(userId, code)
    );
  }
}
