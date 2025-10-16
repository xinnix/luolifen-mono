import { Init, Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { UserInfoEntity } from '../entity/info';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { UserWxEntity } from '../entity/wx';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { UserGuideEntity } from '../entity/guide';

/*
 * 描述
 */
@Provide()
export class UserGuideService extends BaseService {
  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @InjectEntityModel(UserWxEntity)
  userWxEntity: Repository<UserWxEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @InjectEntityModel(UserGuideEntity)
  userGuideEntity: Repository<UserGuideEntity>;

  @Inject()
  ctx;

  async add(param: any) {
    if (Array.isArray(param)) {
      return super.add(param);
    }
    // 先拿到{name,phone}
    const { name, phone } = param;
    const operatorId = this.ctx.admin.userId;
    const operator = await this.baseSysUserEntity.findOne({
      where: {
        id: operatorId,
      },
    });

    const isExist = await this.userGuideEntity.findOne({
      where: {
        phone,
      },
    });
    if (isExist) {
      throw new CoolCommException('该手机号已被绑定美导');
    }
    const dealer = await this.dealerDealerEntity.findOne({
      where: {
        id: operator.dealerId,
      },
    });

    const guide = await this.userGuideEntity.save({
      name,
      phone,
      dealerName: dealer.name,
      dealerId: dealer.id,
      createType: '人工录入',
      createBy: operator.name,
      status: 1,
      guideCode: this.generateGuideCode(),
    });

    this.coolEventManager.emit('guide.add', guide);
    return guide;
  }

  generateGuideCode() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  }
}
