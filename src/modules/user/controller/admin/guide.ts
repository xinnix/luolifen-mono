import { Body, Inject, Post } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, Like, Not, IsNull, In } from 'typeorm';
import { UserGuideEntity } from '../../entity/guide';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';
import { UserGuideService } from '../../service/guide';
/**
 * 用户信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserGuideEntity,
  service: UserGuideService,
  pageQueryOp: {
    fieldEq: ['status', 'dealerId'],
    keyWordLikeFields: ['name', 'phone', 'dealerName'],
  },
})
export class AdminUserGuideController extends BaseController {
  @InjectEntityModel(UserGuideEntity)
  userGuideEntity: Repository<UserGuideEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @Inject()
  userGuideService: UserGuideService;

  /**
   * 同步绑定经销商ID
   */
  @Post('/syncDealerId')
  async syncDealerId(@Body() body: any) {
    const { ids } = body; // 可以传入指定的美导ID数组，如果不传则同步所有

    let guides;
    if (ids && ids.length > 0) {
      guides = await this.userGuideEntity.find({
        where: {
          id: In(ids),
        },
      });
    } else {
      guides = await this.userGuideEntity.find({
        where: {
          dealerName: Not(IsNull()),
          dealerId: IsNull(),
        },
      });
    }

    let successCount = 0;
    let failCount = 0;
    const failList = [];

    for (const guide of guides) {
      if (!guide.dealerName) {
        failCount++;
        failList.push({
          id: guide.id,
          name: guide.name,
          reason: '经销商名称为空',
        });
        continue;
      }

      // 提取dealerName的前半部分（去掉编号部分）
      // const dealerNameParts = guide.dealerName.split('-');
      // const dealerNamePrefix = dealerNameParts[0]; // 只取第一部分作为店铺名称

      // 根据storeName的前缀查找对应的经销商
      const dealer = await this.dealerDealerEntity
        .createQueryBuilder('dealer')
        .where('dealer.name LIKE :storeName', {
          storeName: `${guide.dealerName}%`,
        })
        .getOne();

      if (dealer) {
        // 更新美导的经销商ID
        await this.userGuideEntity.update(guide.id, {
          dealerId: dealer.id,
        });
        successCount++;
      } else {
        failCount++;
        failList.push({
          id: guide.id,
          name: guide.name,
          dealerName: guide.dealerName,
          searchPrefix: guide.dealerName,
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
