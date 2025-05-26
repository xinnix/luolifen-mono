import { Logger } from '@midwayjs/core';
import { CoolCommException, CoolEvent, Event } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ILogger } from '@midwayjs/logger';
import { UserAccountRecordEntity } from '../entity/accountRecord';
import { UserAccountEntity } from '../entity/account';
/**
 * 用户事件处理服务
 */
@CoolEvent()
export class UserEvent {
  @Logger()
  logger: ILogger;
  @InjectEntityModel(UserAccountEntity)
  userAccountEntity: Repository<UserAccountEntity>;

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
}
