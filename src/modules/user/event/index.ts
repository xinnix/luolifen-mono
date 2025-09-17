import { Logger } from '@midwayjs/core';
import { CoolCommException, CoolEvent, Event } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ILogger } from '@midwayjs/logger';
import { UserAccountRecordEntity } from '../entity/accountRecord';
import { UserAccountEntity } from '../entity/account';
import { UserInfoEntity } from '../entity/info';
import { UserExpertEntity } from '../entity/expert';
import { UserGuideEntity } from '../entity/guide';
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

  /**
   * 处理积分记录
   */
  @Event('useraccount.record.create')
  async handleUserAccountRecordCreate(params: any) {
    const {
      appId,
      userId,
      source,
      points,
      status,
      code,
      orderId,
      description,
    } = params;
    const userAccount = await this.userAccountEntity.findOne({
      where: {
        appId,
        userId,
      },
    });
    if (!userAccount) {
      throw new CoolCommException('用户不存在');
    }
    const userAccountRecord = new UserAccountRecordEntity();
    userAccountRecord.appId = appId;
    userAccountRecord.userId = userId;
    userAccountRecord.source = source;
    userAccountRecord.points = points;
    userAccountRecord.status = status;
    userAccountRecord.description = description;
    userAccountRecord.accountId = userAccount.id;
    userAccountRecord.createTime = new Date();
    userAccountRecord.code = code;
    userAccountRecord.orderId = orderId;
    await userAccountRecord.save();
  }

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
    //先找产品专家
    const expert = await this.userExpertEntity.findOne({
      where: {
        phone,
      },
    });
    if (expert) {
      await this.userInfoEntity.update(
        { id: userId },
        { identity: 'expert', identityId: expert.id, dealerId: expert.dealerId }
      );
    }
    //再找美导
    const guide = await this.userGuideEntity.findOne({
      where: {
        phone,
      },
    });
    if (guide) {
      await this.userInfoEntity.update(
        { id: userId },
        { identity: 'guide', identityId: guide.id, dealerId: guide?.dealerId }
      );
    }
  }

  @Event('expert.add')
  async handleExpertAdd(params: any) {
    //新增专家后，查找用户表的手机号，如果一致则把身份同步给用户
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
    if (user) {
      await this.userInfoEntity.update(
        { id: user.id },
        { identity: 'expert', identityId: id, dealerId: expert?.dealerId }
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
    if (user) {
      await this.userInfoEntity.update(
        { id: user.id },
        { identity: 'guide', identityId: id, dealerId: guide?.dealerId }
      );
    }
  }
}
