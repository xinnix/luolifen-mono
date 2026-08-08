import { Init, Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { In, Repository } from 'typeorm';
import { UserInfoEntity } from '../entity/info';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { UserWxEntity } from '../entity/wx';
import { UserExpertEntity } from '../entity/expert';
import { BaseSysUserEntity } from '../../base/entity/sys/user';
import { UserGuideEntity } from '../entity/guide';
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

  @InjectEntityModel(UserGuideEntity)
  userGuideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(BaseSysUserEntity)
  baseSysUserEntity: Repository<BaseSysUserEntity>;

  @Inject()
  ctx;

  async add(param) {
    //判断是 param 是数据还是单条数据
    if (Array.isArray(param)) {
      return super.add(param);
    }
    const { name, phone, dealerId: inputDealerId } = param;
    // 操作人：员工取绑定的管理员ID，管理员取自身ID；ctx.admin 仅在管理后台请求中存在
    const operatorId = this.ctx.staff?.adminId || this.ctx.admin?.userId;
    if (!operatorId) {
      throw new CoolCommException('缺少门店信息,请先绑定经销商管理员');
    }
    const operator = await this.baseSysUserEntity.findOne({
      where: {
        id: operatorId,
      },
    });

    // 确定 dealerId (关键修改)
    let dealerId: number;
    if (inputDealerId) {
      dealerId = inputDealerId;  // 管理员传入的门店ID
    } else if (operator?.dealerId) {
      dealerId = operator.dealerId;  // 经销商操作者的门店ID
    } else {
      throw new CoolCommException('缺少门店信息,请选择门店');
    }

    const isGuide = await this.userGuideEntity.findOne({
      where: {
        phone,
      },
    });
    if (isGuide) {
      throw new CoolCommException('该手机号已绑定美导，该用户只能拥有一种身份');
    }

    const isExist = await this.userExpertEntity.findOne({
      where: {
        phone,
      },
    });
    if (isExist) {
      throw new CoolCommException('该手机号已被绑定产品专家，请联系管理员');
    }

    // 查询门店信息
    const dealer = await this.dealerDealerEntity.findOne({
      where: {
        id: dealerId,
      },
    });
    if (!dealer) {
      throw new CoolCommException('门店不存在');
    }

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
      createBy: operator?.name || '管理员',
      status: 1,
    });
    this.coolEventManager.emit('expert.add', expert);
    return expert;
  }

  async page(query: any, option?: any, connectionName?: any) {
    const result = await super.page(query, option, connectionName);
    const list = result?.list || [];
    if (list.length > 0) {
      const ids = list.map((item: any) => Number(item.id)).filter(Boolean);
      if (ids.length > 0) {
        // 查所有 identity=expert 且指向这些专家的微信用户账号，用于展示微信关联状态
        const bound = await this.userInfoEntity
          .createQueryBuilder('ui')
          .select('ui.identityId', 'identityId')
          .addSelect('ui.id', 'boundUserId')
          .addSelect('ui.nickName', 'nickName')
          .where('ui.identity = :identity', { identity: 'expert' })
          .andWhere('ui.identityId IN (:...ids)', { ids })
          .getRawMany();
        const map = new Map<number, any>();
        for (const row of bound) {
          const expertId = Number(row.identityId);
          if (!map.has(expertId)) map.set(expertId, row);
        }
        list.forEach((item: any) => {
          const b = map.get(Number(item.id));
          item.boundUserId = b ? Number(b.boundUserId) : null;
          item.boundUserNickName = b?.nickName || null;
        });
      }
    }
    return result;
  }

  generateSalerCode() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  }

  async update(param: any): Promise<void> {
    console.log(param);
    // 在变更状态时要同步更新用户的角色

    const user = await this.userInfoEntity.findOne({
      where: {
        identityId: param.id,
      },
    });
    if (user && param.status !== undefined) {
      user.identity = param.status === 1 ? 'expert' : 'user';
      await this.userInfoEntity.save(user);
    }

    return super.update(param);
  }

  async delete(ids: any): Promise<void> {
    // 删除时要同步删除用户的角色
    await this.userInfoEntity.update(
      {
        identityId: In(ids),
      },
      {
        identity: 'user',
        identityId: null,
      }
    );
    return super.delete(ids);
  }

  /**
   * 迁移产品专家到目标门店
   * @param param { id 专家ID, toDealerId 目标门店ID }
   */
  async migrate(param: any) {
    const { id, toDealerId } = param || {};
    if (!id || !toDealerId) {
      throw new CoolCommException('缺少必要参数');
    }
    if (Number(toDealerId) <= 0) {
      throw new CoolCommException('目标门店不合法');
    }
    const expert = await this.userExpertEntity.findOne({
      where: {
        id,
      },
    });
    if (!expert) {
      throw new CoolCommException('产品专家不存在');
    }
    if (Number(expert.dealerId) === Number(toDealerId)) {
      throw new CoolCommException('目标门店与原门店相同，无需迁移');
    }
    const target = await this.dealerDealerEntity.findOne({
      where: {
        id: toDealerId,
      },
    });
    if (!target) {
      throw new CoolCommException('目标门店不存在');
    }
    // 产品专家归属门店，目标必须是门店
    if (target.isStore !== 1 && target.level < 2) {
      throw new CoolCommException('目标必须是门店');
    }
    // 上级经销商（dealerName 为冗余字段，同步改）
    const parent = target.parentId
      ? await this.dealerDealerEntity.findOne({
          where: {
            id: target.parentId,
          },
        })
      : null;
    await this.userExpertEntity.update(expert.id, {
      dealerId: target.id,
      storeName: target.name + '-' + target.dealerCode,
      dealerName: parent ? parent.name + '-' + parent.dealerCode : target.name + '-' + target.dealerCode,
      area: [target.province, target.city, target.district].filter(Boolean).join('/'),
      address: target.address,
    });
    return this.userExpertEntity.findOne({
      where: {
        id: expert.id,
      },
    });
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
