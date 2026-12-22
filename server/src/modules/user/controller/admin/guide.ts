import { Body, Get, Inject, Post, Query } from '@midwayjs/core';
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
    // 注意：本页不用 fieldEq / keyWordLikeFields —— 二者均生成参数化占位符，
    // 而 cool-midway page 通过 getSql()+sqlParams 执行，sqlParams 为实例共享、
    // 仅在 nativeQuery 末尾清空，list/page 调用不会在开头重置，一旦有残留/并发
    // 就会导致占位符与参数错位报 ER_PARSE_ERROR。故所有条件均在 extend 内
    // 用内联值处理（参考 expert.ts / account.ts）。
    extend: async (find: SelectQueryBuilder<UserGuideEntity>, ctx?: any) => {
      const syncStatus = ctx?.request?.body?.syncStatus;
      const brandId = Number(ctx?.request?.body?.brandId);
      const name = ctx?.request?.body?.name;
      const phone = ctx?.request?.body?.phone;

      // 关键字搜索：keyWord 在姓名/手机号/门店名中模糊搜索。
      // 不用 keyWordLikeFields（参数化占位符，见上方注释），内联并转义反斜杠与单引号。
      const keyword = ctx?.request?.body?.keyWord;
      if (keyword || keyword === 0) {
        const kw = String(keyword).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        find.andWhere(
          `(a.name LIKE '%${kw}%' OR a.phone LIKE '%${kw}%' OR a.dealerName LIKE '%${kw}%')`
        );
      }

      // 帐号状态筛选：不走 fieldEq（参数化占位符，见上方注释），内联处理
      const status = ctx?.request?.body?.status;
      if (status === 0 || status === 1) {
        find.andWhere(`a.status = ${Number(status)}`);
      }

      // 经销商过滤（前端 POST body.dealerId）：
      // 内联值而非参数化 andWhere，避免 sqlParams 错位（见上方注释）。
      const reqDealerId = Number(ctx?.request?.body?.dealerId);
      if (Number.isFinite(reqDealerId)) {
        find.andWhere(`a.dealerId = ${reqDealerId}`);
      }

      // 姓名模糊搜索（内联并转义反斜杠与单引号，防注入）
      if (name) {
        const nm = String(name).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        find.andWhere(`a.name LIKE '%${nm}%'`);
      }
      // 手机号模糊搜索（内联并转义反斜杠与单引号，防注入）
      if (phone) {
        const ph = String(phone).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        find.andWhere(`a.phone LIKE '%${ph}%'`);
      }

      // 同步状态筛选
      if (syncStatus === 'synced') {
        find.andWhere('a.dealerId IS NOT NULL');
      } else if (syncStatus === 'unsynced') {
        find.andWhere('a.dealerId IS NULL');
      }

      // 品牌筛选：优先按美导自身归属品牌（导入时指定 brandId）过滤；
      // 未归属品牌的历史数据回退到「所属经销商代理品牌」口径，避免老数据在品牌筛选下消失。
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
        const dealerCond =
          ids.length > 0 ? `a.dealerId IN (${ids.join(',')})` : '1 = 0';
        find.andWhere(
          `(a.brandId = ${brandId} OR (a.brandId IS NULL AND ${dealerCond}))`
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

  @Inject()
  ctx;

  /**
   * 批量导入美导（Excel，行级校验，失败行收集进 failList 供前端导出失败清单）
   */
  @Post('/importGuides')
  async importGuides(@Body() body: any) {
    return this.ok(await this.userGuideService.importGuides(body));
  }

  /**
   * 人工指认关联管理员账号(校验手机号一致,优先于自动供给与回填 SQL)
   */
  @Post('/bindAdminUser')
  async bindAdminUser(@Body() body: any) {
    const { id, adminUserId } = body;
    return this.ok(
      await this.userGuideService.bindAdminUser(Number(id), Number(adminUserId))
    );
  }

  /**
   * 解除关联管理员账号
   */
  @Post('/unbindAdminUser')
  async unbindAdminUser(@Body('id') id: number) {
    return this.ok(await this.userGuideService.unbindAdminUser(Number(id)));
  }

  /**
   * 指认弹窗数据:同手机号的启用管理员账号
   */
  @Post('/bindCandidates')
  async bindCandidates(@Body('id') id: number) {
    return this.ok(await this.userGuideService.bindCandidates(Number(id)));
  }

  /**
   * 调整美导归属（总部或经销商，不能是门店）
   */
  @Post('/bindDealer')
  async bindDealer(@Body() body: any) {
    return this.ok(
      await this.userGuideService.bindDealer(
        Number(body?.id),
        Number(body?.dealerId)
      )
    );
  }

  /**
   * 可作归属的经销商/总部选项
   */
  @Get('/dealerOptions')
  async dealerOptions() {
    return this.ok(await this.userGuideService.dealerOptions());
  }

  /**
   * 可选门店列表（下辖门店配置用）
   */
  @Get('/storeOptions')
  async storeOptions(@Query() query: any) {
    const dealerId =
      query?.dealerId != null && query?.dealerId !== ''
        ? Number(query.dealerId)
        : undefined;
    const limit =
      query?.limit != null && query?.limit !== ''
        ? Number(query.limit)
        : undefined;
    return this.ok(
      await this.userGuideService.storeOptions({
        keyword: query?.keyword,
        dealerId,
        limit,
      })
    );
  }

  /**
   * 某美导已绑定的下辖门店
   */
  @Get('/stores')
  async stores(@Query('guideId') guideId: any) {
    return this.ok(await this.userGuideService.guideStores(Number(guideId)));
  }

  /**
   * 保存某美导的下辖门店（整体替换）
   */
  @Post('/saveStores')
  async saveStores(@Body() body: any) {
    const admin = this.ctx?.admin;
    const operator = {
      id: admin?.userId != null ? Number(admin.userId) : undefined,
      name: admin?.name ? String(admin.name) : undefined,
    };
    return this.ok(
      await this.userGuideService.saveStores(
        body?.guideId,
        body?.storeIds,
        operator
      )
    );
  }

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
