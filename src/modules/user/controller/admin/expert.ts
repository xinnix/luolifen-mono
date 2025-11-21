import { Body, Inject, Post } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, Like, Not, IsNull, In } from 'typeorm';
import { UserExpertEntity } from '../../entity/expert';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';
import { UserExpertService } from '../../service/expert';
/**
 * 用户信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserExpertEntity,
  service: UserExpertService,
  pageQueryOp: {
    fieldEq: ['status', 'dealerId', 'name', 'phone'],
    keyWordLikeFields: ['name', 'phone', 'dealerName'],
  },
})
export class AdminUserExpertController extends BaseController {
  @InjectEntityModel(UserExpertEntity)
  userExpertEntity: Repository<UserExpertEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @Inject()
  userExpertService: UserExpertService;

  /**
   * 同步绑定经销商ID
   */
  @Post('/syncDealerId')
  async syncDealerId(@Body() body: any) {
    const { ids } = body; // 可以传入指定的专家ID数组，如果不传则同步所有

    let experts;
    if (ids && ids.length > 0) {
      experts = await this.userExpertEntity.find({
        where: {
          id: In(ids),
        },
      });
    } else {
      experts = await this.userExpertEntity.find({
        where: {
          dealerName: Not(IsNull()),
          dealerId: IsNull(),
        },
      });
    }

    let successCount = 0;
    let failCount = 0;
    const failList = [];

    for (const expert of experts) {
      if (!expert.storeName) {
        failCount++;
        failList.push({
          id: expert.id,
          name: expert.name,
          reason: '经销商名称为空',
        });
        continue;
      }

      // 提取dealerName的前半部分（去掉编号部分）
      const dealerNameParts = expert.storeName.split('-');
      const dealerNamePrefix = dealerNameParts[0]; // 只取第一部分作为店铺名称

      // 根据storeName的前缀查找对应的经销商
      const dealer = await this.dealerDealerEntity
        .createQueryBuilder('dealer')
        .where('dealer.name LIKE :storeName', {
          storeName: `${dealerNamePrefix}%`,
        })
        .getOne();

      if (dealer) {
        // 更新专家的经销商ID
        await this.userExpertEntity.update(expert.id, {
          dealerId: dealer.id,
        });
        successCount++;
      } else {
        failCount++;
        failList.push({
          id: expert.id,
          name: expert.name,
          dealerName: expert.dealerName,
          reason: '未找到匹配的经销商',
        });
      }
    }

    return this.ok({
      message: `同步完成，成功：${successCount}条，失败：${failCount}条`,
      successCount,
      failCount,
      failList,
    });
  }
}
