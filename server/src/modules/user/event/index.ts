import { Inject } from '@midwayjs/core';
import { CoolCommException, CoolEvent, Event } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { UserInfoEntity } from '../entity/info';
import { UserExpertEntity } from '../entity/expert';
import { UserGuideEntity } from '../entity/guide';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
import { UserAccountService } from '../service/account';
/**
 * 用户事件处理服务
 */
@CoolEvent()
export class UserEvent {
  @Inject()
  userAccountService: UserAccountService;

  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;

  @InjectEntityModel(UserExpertEntity)
  userExpertEntity: Repository<UserExpertEntity>;

  @InjectEntityModel(UserGuideEntity)
  userGuideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @Event('user.login')
  async bindIdentity(params: any) {
    //处理用户注册后，在 expert 和 guide中查找匹配的手机号，如果一致，则同步身份给用户
    const { userId, phone } = params;
    const user = await this.userInfoEntity.findOne({
      where: {
        id: userId,
      },
    });
    if (!user) {
      throw new CoolCommException('用户不存在');
    }
    //先找美容师
    const expert = await this.userExpertEntity.findOne({
      where: {
        phone,
        status: 1,
      },
    });
    if (expert) {
      const dealer = await this.dealerDealerEntity.findOne({
        where: {
          id: expert?.dealerId,
        },
      });
      await this.userInfoEntity.update(
        { id: userId },
        {
          identity: 'expert',
          identityId: expert.id,
          dealerId: expert.dealerId,
          dealerName: dealer?.name,
          realName: expert?.name,
        }
      );
    }
    //再找美导
    const guide = await this.userGuideEntity.findOne({
      where: {
        phone,
        status: 1,
      },
    });
    if (guide) {
      const dealer = await this.dealerDealerEntity.findOne({
        where: {
          id: guide?.dealerId,
        },
      });
      await this.userInfoEntity.update(
        { id: userId },
        {
          identity: 'guide',
          identityId: guide.id,
          dealerId: dealer?.id,
          dealerName: dealer?.name,
          realName: guide?.name,
        }
      );
    }
  }

  @Event('user.login')
  async associatePendingAccounts(params: any) {
    // 情形B：用户注册并授权手机号后，把同一手机号下尚未关联的品牌客户账户回填 userId/合并。
    // 实现已收敛到 UserAccountService.associatePendingAccountsForUser，
    // 与「扫码领分事务内按手机号关联导入账户」共用同一份合并逻辑（唯一来源）。
    const { userId, phone } = params;
    if (!userId || !phone) return;
    await this.userAccountService.associatePendingAccountsForUser({
      userId,
      phone,
    });
  }

  @Event('expert.add')
  async handleExpertAdd(params: any) {
    //新增美容师后，查找用户表的手机号，如果一致则把身份同步给用户
    const { id, phone } = params;
    const expertId = Number(id);
    const expert =
      Number.isInteger(expertId) && expertId > 0
        ? await this.userExpertEntity.findOne({
            where: {
              id: expertId,
            },
          })
        : null;
    const user = await this.userInfoEntity.findOne({
      where: {
        phone,
      },
    });
    const dealer = await this.dealerDealerEntity.findOne({
      where: {
        id: expert?.dealerId,
      },
    });
    if (user) {
      await this.userInfoEntity.update(
        { id: user.id },
        {
          identity: 'expert',
          identityId: id,
          dealerId: expert?.dealerId,
          dealerName: dealer?.name,
          realName: expert?.name,
        }
      );
    }
  }

  @Event('guide.add')
  async handleGuideAdd(params: any) {
    //新增美导后，查找用户表的手机号，如果一致则把身份同步给用户
    const { id, phone } = params;
    const guide = await this.userGuideEntity.findOne({
      where: {
        id,
      },
    });
    const user = await this.userInfoEntity.findOne({
      where: {
        phone,
      },
    });
    const dealer = await this.dealerDealerEntity.findOne({
      where: {
        id: guide?.dealerId,
      },
    });
    if (user) {
      await this.userInfoEntity.update(
        { id: user.id },
        {
          identity: 'guide',
          identityId: id,
          dealerId: guide?.dealerId,
          dealerName: dealer?.name,
          realName: guide?.name,
        }
      );
    }
  }
}
