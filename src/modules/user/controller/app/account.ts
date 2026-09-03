import { CoolController, BaseController } from '@cool-midway/core';
import { UserAccountEntity } from '../../entity/account';
import { Body, Get, Inject, Post, Query } from '@midwayjs/core';
import { UserAccountService } from '../../service/account';

/**
 * 用户信息
 */
@CoolController({
  // 移除通用 add：禁止任意登录用户直接插入积分账户（账户只允许扫码领分/后台创建客户两个入口）
  api: ['delete', 'update', 'info', 'list', 'page'],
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
    @Query('brandId') brandId: number,
    @Query('accountType') accountType?: string
  ) {
    // accountType 可选：不传→按品牌合并视图；传 0/1→精确取对应账户类型行
    const at =
      accountType === undefined || accountType === null || accountType === ''
        ? undefined
        : Number(accountType);
    return this.ok(
      await this.userAccountService.getAccountInfoByUserId(
        userId,
        brandId,
        undefined,
        undefined,
        at
      )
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
