import { Body, Inject, Post } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, Not, IsNull, In, SelectQueryBuilder } from 'typeorm';
import { UserExpertEntity } from '../../entity/expert';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';
import { UserExpertService } from '../../service/expert';
import { DealerDealerService } from '../../../dealer/service/dealer';
/**
 * 用户信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: UserExpertEntity,
  service: UserExpertService,
  pageQueryOp: {
    // 注意：dealerId 不走 fieldEq（fieldEq 会产生参数化占位符，而 cool-midway
    // page 的 sqlParams 不与 getSql() 占位符对齐，且 sqlParams 为实例共享、仅
    // 在 nativeQuery 末尾清空，list/page 调用不会在开头重置，一旦有残留/并发
    // 就会导致 LIMIT 占位符错位报 ER_PARSE_ERROR）。故经销商过滤在 extend 内
    // 用内联处理（见下方 extend，参考 info.ts / account.ts）。
    fieldEq: ['status'],
    keyWordLikeFields: ['name', 'phone', 'dealerName'],
    extend: async (find: SelectQueryBuilder<UserExpertEntity>, ctx?: any) => {
      const syncStatus = ctx?.request?.body?.syncStatus;
      const brandId = Number(ctx?.request?.body?.brandId);
      const name = ctx?.request?.body?.name;
      const phone = ctx?.request?.body?.phone;

      // 经销商过滤（前端 POST body.dealerId，经销商详情"美容师"用）：
      // 内联值而非参数化 andWhere，避免 sqlParams 错位（见上方注释）。
      const reqDealerId = Number(ctx?.request?.body?.dealerId);
      if (Number.isFinite(reqDealerId)) {
        find.andWhere(`a.dealerId = ${reqDealerId}`);
      }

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
export class AdminUserExpertController extends BaseController {
  @InjectEntityModel(UserExpertEntity)
  userExpertEntity: Repository<UserExpertEntity>;

  @InjectEntityModel(DealerDealerEntity)
  dealerDealerEntity: Repository<DealerDealerEntity>;

  @Inject()
  userExpertService: UserExpertService;

  /**
   * 迁移美容师到目标门店
   */
  @Post('/migrate')
  async migrate(@Body() body: any) {
    return this.ok(await this.userExpertService.migrate(body));
  }

  /**
   * 同步绑定经销商ID
   */
  @Post('/syncDealerId')
  async syncDealerId(@Body() body: any) {
    const { ids } = body; // 可以传入指定的美容师ID数组，如果不传则同步所有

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
        // 更新美容师的经销商ID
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
