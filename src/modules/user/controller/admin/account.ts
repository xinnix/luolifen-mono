import { CoolController, BaseController } from '@cool-midway/core';
import { Body, Inject, Post } from '@midwayjs/core';
import { UserAccountEntity } from '../../entity/account';
import { UserAccountService } from '../../service/account';

/**
 * 用户积分账户（按品牌隔离）
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserAccountEntity,
  pageQueryOp: {
    fieldEq: ['userId', 'brandId'],
  },
})
export class AdminUserAccountController extends BaseController {
  @Inject()
  userAccountService: UserAccountService;

  /**
   * 手动调整某用户某品牌积分（自动写一条 source=MANUAL 的流水）
   */
  @Post('/adjust')
  async adjust(@Body() body) {
    const { userId, brandId, points, description } = body;
    return this.ok(
      await this.userAccountService.updateUserPointsLocal({
        userId,
        points,
        detail: {
          brandId,
          source: 'MANUAL',
          description: description || '后台手动调整',
        },
      })
    );
  }
}
