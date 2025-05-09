import { Init, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { WishWishEntity } from '../entity/wish';
import { UserInfoEntity } from '../../user/entity/info';
/**
 * 描述
 */
@Provide()
export class WishWishService extends BaseService {
  @InjectEntityModel(WishWishEntity)
  wishWishEntity: Repository<WishWishEntity>;
  @InjectEntityModel(UserInfoEntity)
  userInfoEntity: Repository<UserInfoEntity>;
  /**
   * 描述
   */
  async helpWish(wishId: number, helperId: number, helpType: string) {
    const wish = await this.wishWishEntity.findOne({
      where: {
        id: wishId,
      },
    });
    if (!wish) {
      throw new Error('愿望不存在');
    }
    if (wish.status !== 0) {
      throw new Error('愿望已结束');
    }
    if (wish.helpers.some(helper => helper.helperId === helperId)) {
      throw new Error('你已经帮助过这个愿望');
    }
    if (wish.userId === helperId) {
      throw new Error('不能帮助自己');
    }
    const user = await this.userInfoEntity.findOne({
      where: {
        id: helperId,
      },
    });
    if (!user) {
      throw new Error('用户不存在');
    }
    wish.helpers.push({
      helperId,
      helpType,
      helpTime: new Date(),
      helpPoints: 1,
      userName: user.nickName,
      userImage: user.avatarUrl,
    });
    await this.wishWishEntity.save(wish);
  }
}
