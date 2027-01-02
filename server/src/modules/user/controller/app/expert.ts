import { CoolController, BaseController } from '@cool-midway/core';
import { Body, Get, Inject, Post } from '@midwayjs/core';
import { UserExpertService } from '../../service/expert';
import { UserExpertEntity } from '../../entity/expert';
import { UserInfoEntity } from '../../entity/info';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
/**
 * 描述
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserExpertEntity,
  service: UserExpertService,
  pageQueryOp: {
    fieldEq: ['status', 'dealerId'],
    keyWordLikeFields: ['name', 'phone'],
  },
})
export class AppUserExpertController extends BaseController {
  @Inject()
  ctx;

  @Inject()
  userExpertService: UserExpertService;

  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @InjectEntityModel(UserExpertEntity)
  userExpertEntity: Repository<UserExpertEntity>;

  @Post('/register')
  async register(@Body() body: any) {
    const { appId, registerCode, realName } = body;
    const userId = this.ctx.user.id;
    const expert = await this.userExpertService.register(
      userId,
      appId,
      registerCode,
      realName
    );
    return this.ok(expert);
  }

  @Get('/dealer', { summary: '获取当前美容师的门店信息' })
  async dealer() {
    const userId = this.ctx.user.id;
    const userInfo = await this.userInfoEntity.findOneBy({ id: userId });
    const expertId = Number(userInfo?.identityId);
    if (
      !userInfo ||
      userInfo.identity !== 'expert' ||
      !Number.isInteger(expertId) ||
      expertId <= 0
    ) {
      return this.ok(null);
    }
    const expert = await this.userExpertEntity.findOneBy({ id: expertId });
    if (!expert) {
      return this.ok(null);
    }
    return this.ok({
      dealerId: expert.dealerId,
      storeName: expert.storeName,
      dealerName: expert.dealerName,
    });
  }
}
