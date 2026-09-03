import { Logger } from '@midwayjs/core';
import { CoolCommException, CoolEvent, Event } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { ILogger } from '@midwayjs/logger';
import { UserAccountRecordEntity } from '../entity/accountRecord';
import { UserAccountEntity } from '../entity/account';
import { UserInfoEntity } from '../entity/info';
import { UserExpertEntity } from '../entity/expert';
import { UserGuideEntity } from '../entity/guide';
import { DealerDealerEntity } from '../../dealer/entity/dealer';
/**
 * 用户事件处理服务
 */
@CoolEvent()
export class UserEvent {
  @Logger()
  logger: ILogger;
  @InjectEntityModel(UserAccountEntity)
  userAccountEntity: Repository<UserAccountEntity>;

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
    // 情形B：用户注册并授权手机号后，把同一手机号下尚未关联的品牌客户账户回填 userId
    const { userId, phone } = params;
    if (!userId || !phone) return;
    const pending = await this.userAccountEntity.find({
      where: {
        phone,
        userId: IsNull(),
      },
    });
    if (!pending.length) return;
    for (const account of pending) {
      try {
        // 同用户同品牌已有账户（多为“先扫码领分、后绑定手机号”产生：扫码时手机号未绑，
        // 账户 userId 为空，绑定时退回手机号匹配到挂起的后台客户账户）。
        // 此时直接回填 userId 会撞 (userId, brandId) 唯一索引 → 把挂起账户的积分/门店归属
        // 合并进既有账户，再删除挂起账户，避免关联失败。
        // 只与同账户类型（同积分池）的行合并：拆分后同人同品牌可能有用户账户(accountType=0)
        // 与美容师账户(accountType=1)两条，若跨类型合并会把两个积分池倒错。
        // 挂起的品牌客户账户恒为用户账户(0)，故合并目标限定同类型。
        const existing = await this.userAccountEntity.findOne({
          where: {
            userId,
            brandId: account.brandId,
            accountType: account.accountType ?? 0,
          },
        });
        if (existing) {
          existing.currentPoints += account.currentPoints || 0;
          existing.totalPoints += account.totalPoints || 0;
          existing.salePoints += account.salePoints || 0;
          existing.totalSalePoints += account.totalSalePoints || 0;
          existing.isBound = 1;
          if (!existing.name && account.name) {
            existing.name = account.name;
          }
          if (!existing.dealerId && account.dealerId) {
            existing.dealerId = account.dealerId;
            existing.dealerName = account.dealerName;
          }
          await this.userAccountEntity.save(existing);
          await this.userAccountEntity.delete(account.id);
        } else {
          account.userId = userId;
          account.isBound = 1;
          await this.userAccountEntity.save(account);
        }
        // 顺带把账户里录入的姓名回填为用户的真实姓名（若用户尚无姓名）
        if (account.name) {
          await this.userInfoEntity.update(
            { id: userId },
            { realName: account.name }
          );
        }
      } catch (error) {
        this.logger.error(
          `关联品牌客户账户失败: userId=${userId}, phone=${phone}, accountId=${account.id}, ${error.message}`
        );
      }
    }
  }

  @Event('expert.add')
  async handleExpertAdd(params: any) {
    //新增美容师后，查找用户表的手机号，如果一致则把身份同步给用户
    const { id, phone } = params;
    const expert = await this.userExpertEntity.findOne({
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
