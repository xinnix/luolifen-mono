import { Init, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { UserInfoEntity } from '../entity/info';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { UserWxEntity } from '../entity/wx';

/**
 * 描述
 */
@Provide()
export class UserExpertService extends BaseService {
  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @InjectEntityModel(UserWxEntity)
  userWxEntity: Repository<UserWxEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  /**
   * 描述
   */
  async register(
    userId: number,
    appId: string,
    registerCode: string,
    realName: string
  ) {
    //找到这个邀请码的经销商
    const dealer = await this.dealerDealerEntity.findOne({
      where: {
        registerCode: registerCode.toUpperCase(),
      },
    });
    if (!dealer) {
      throw new CoolCommException('邀请码不存在');
    }
    const user = await this.userInfoEntity.findOne({
      where: {
        id: userId,
      },
    });
    if (!user) {
      throw new CoolCommException('用户不存在');
    }
    user.realName = realName;
    await this.userInfoEntity.save(user);

    const userWx = await this.userWxEntity.findOne({
      where: {
        unionid: user.unionid,
        appId: appId,
      },
    });
    if (!userWx) {
      throw new CoolCommException('用户不存在');
    }
    userWx.identity = 1;
    userWx.dealerId = dealer.id;
    userWx.dealerName = dealer.name;
    await this.userWxEntity.save(userWx);

    return userWx;
  }
}
