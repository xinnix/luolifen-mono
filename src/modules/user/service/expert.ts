import { Init, Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { UserInfoEntity } from '../entity/info';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { UserWxEntity } from '../entity/wx';
import { UserExpertEntity } from '../entity/expert';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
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

  @InjectEntityModel(UserExpertEntity)
  userExpertEntity: Repository<UserExpertEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @Inject()
  ctx;

  async add(param) {
    //判断是 param 是数据还是单条数据
    if (Array.isArray(param)) {
      return super.add(param);
    }
    const { name, phone } = param;
    const operatorId = this.ctx.staff?.adminId || this.ctx.admin.userId;
    const operator = await this.baseSysUserEntity.findOne({
      where: {
        id: operatorId,
      },
    });

    const isExist = await this.userExpertEntity.findOne({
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
    const parentDealer = await this.dealerDealerEntity.findOne({
      where: {
        id: dealer?.parentId,
      },
    });
    const expert = await this.userExpertEntity.save({
      name,
      phone,
      dealerId: dealer.id,
      area: dealer.province + '/' + dealer.city + '/' + dealer.district,
      address: dealer.address,
      salerCode: this.generateSalerCode(),
      dealerName: parentDealer?.name + '-' + parentDealer?.dealerCode,
      storeName: dealer?.name + '-' + dealer?.dealerCode,
      createType: '人工录入',
      createBy: operator?.name,
      status: 1,
    });
    this.coolEventManager.emit('expert.add', expert);
    return expert;
  }

  generateSalerCode() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  }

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
