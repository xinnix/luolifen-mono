import { Body, Inject, Post } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, Not, IsNull, In, SelectQueryBuilder } from 'typeorm';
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
    extend: async (find: SelectQueryBuilder<UserGuideEntity>, ctx?: any) => {
      const syncStatus = ctx?.request?.body?.syncStatus;
      const brandId = Number(ctx?.request?.body?.brandId);

      // 同步状态筛选
      if (syncStatus === 'synced') {
        find.andWhere('a.dealerId IS NOT NULL');
      } else if (syncStatus === 'unsynced') {
        find.andWhere('a.dealerId IS NULL');
      }

      // 品牌筛选：通过 dealerId 关联经销商，查找品牌Ids中包含该品牌的经销商
      // 注意：cool-midway page 通过 getSql()+sqlParams 执行原生查询，
      // extend 内若使用参数化 andWhere，参数不会被 sqlParams 收集，
      // 会造成占位符与参数数量错位（LIMIT 报语法错），故用内联。
      // brandId 已经过 Number 校验，无注入风险。
      if (Number.isFinite(brandId) && brandId > 0) {
        find.andWhere(
          `a.dealerId IN (SELECT d.id FROM dealer_dealer d WHERE FIND_IN_SET(${brandId}, d.brandIds))`
        );
      }
    },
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
