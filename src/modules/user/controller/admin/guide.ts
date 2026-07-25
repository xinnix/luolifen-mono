import { Body, Inject, Post } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, Not, IsNull, In, SelectQueryBuilder } from 'typeorm';
import { UserGuideEntity } from '../../entity/guide';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';
import { UserGuideService } from '../../service/guide';
import { DealerDealerService } from '../../../dealer/service/dealer';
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
      const name = ctx?.request?.body?.name;
      const phone = ctx?.request?.body?.phone;

      // 姓名模糊搜索（不使用 fieldLike，避免 Cool-Admin getSql() 参数错位）
      if (name) {
        find.andWhere(`a.name LIKE '%${name}%'`);
      }
      // 手机号模糊搜索
      if (phone) {
        find.andWhere(`a.phone LIKE '%${phone}%'`);
      }

      // 同步状态筛选
      if (syncStatus === 'synced') {
        find.andWhere('a.dealerId IS NOT NULL');
      } else if (syncStatus === 'unsynced') {
        find.andWhere('a.dealerId IS NULL');
      }

      // 品牌筛选：通过 dealerId 关联经销商，查找品牌Ids中包含该品牌的经销商
      // 注意：cool-midway page 通过 getSql()+sqlParams 执行原生查询。
      // extend 内不可使用含 FROM 的子查询（getSql().split('FROM')
      // 取最后一段会截错），也不可使用参数化 andWhere（参数不会被
      // sqlParams 收集，导致 LIMIT 占位符错位），故先查出 dealerId 再内联。
      if (Number.isFinite(brandId) && brandId > 0) {
        const dealerService = await ctx.requestContext.getAsync(
          DealerDealerService
        );
        const rows = await dealerService.dealerDealerEntity
          .createQueryBuilder('d')
          .select('d.id')
          .where('FIND_IN_SET(:brandId, d.brandIds) > 0', { brandId })
          .getRawMany();
        const ids = rows
          .map((r: any) => Number(r?.d_id))
          .filter((n: number) => n > 0);
        if (ids.length > 0) {
          find.andWhere(`a.dealerId IN (${ids.join(',')})`);
        } else {
          find.andWhere('1 = 0');
        }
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
