import { Init, Inject, Provide } from '@midwayjs/core';
import { BaseService, CoolCommException } from '@cool-midway/core';
import { Equal, Repository } from 'typeorm';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { UserAccountEntity } from '../entity/account';
/**
 * 地址
 */
@Provide()
export class UserAccountService extends BaseService {
  @InjectEntityModel(UserAccountEntity)
  userAccountEntity: Repository<UserAccountEntity>;

  @Inject()
  ctx;

  async getAccountInfoByUserId(userId: number, appId: string) {
    const res = await this.userAccountEntity.findOneBy({
      userId: userId,
      appId: appId,
    });
    if (!res) {
      await this.userAccountEntity.save({
        userId,
        appId,
        currentPoints: 0,
        totalPoints: 0,
      });
    }
    return (
      res || {
        currentPoints: 0,
        totalPoints: 0,
      }
    );
  }
  async updateUserPoints(userId: number, appId: string, points: number) {
    const account = await this.getAccountInfoByUserId(userId, appId);

    account.currentPoints += points;
    if (account.currentPoints < 0) {
      throw new CoolCommException('积分不足');
    }
    if (points > 0) {
      account.totalPoints += points;
    }
    await this.userAccountEntity.save(account);
  }
}
