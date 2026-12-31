import { Body, Inject, Post } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, IsNull, In, SelectQueryBuilder } from 'typeorm';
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
    // 注意：本页不用 fieldEq / keyWordLikeFields —— 二者均生成参数化占位符，
    // 而 cool-midway page 通过 getSql()+sqlParams 执行，sqlParams 为实例共享、
    // 仅在 nativeQuery 末尾清空，list/page 调用不会在开头重置，一旦有残留/并发
    // 就会导致占位符与参数错位报 ER_PARSE_ERROR（如 keyword 搜索时
    // `name like 0 OR phone like 20 OR dealerName like ?` + LIMIT 错位）。
    // 故所有条件均在 extend 内用内联值处理（参考 info.ts / account.ts）。
    extend: async (find: SelectQueryBuilder<UserExpertEntity>, ctx?: any) => {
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

      // 经销商过滤（前端 POST body.dealerId，经销商详情"美容师"用）：
      // 内联值而非参数化 andWhere，避免 sqlParams 错位（见上方注释）。
      const reqDealerId = Number(ctx?.request?.body?.dealerId);
      if (Number.isFinite(reqDealerId)) {
        find.andWhere(`a.dealerId = ${reqDealerId}`);
      }

      // 归属门店过滤（前端 POST body.storeId，门店归属确认后的按门店查美容师）：
      // 同上内联值；storeId=null（归属未确认）的行不参与该过滤结果。
      const reqStoreId = Number(ctx?.request?.body?.storeId);
      if (Number.isFinite(reqStoreId) && reqStoreId > 0) {
        find.andWhere(`a.storeId = ${reqStoreId}`);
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
   * 人工指认关联管理员账号(校验手机号一致,优先于自动供给与回填 SQL)
   */
  @Post('/bindAdminUser')
  async bindAdminUser(@Body() body: any) {
    const { id, adminUserId } = body;
    return this.ok(
      await this.userExpertService.bindAdminUser(
        Number(id),
        Number(adminUserId)
      )
    );
  }

  /**
   * 解除关联管理员账号
   */
  @Post('/unbindAdminUser')
  async unbindAdminUser(@Body('id') id: number) {
    return this.ok(await this.userExpertService.unbindAdminUser(Number(id)));
  }

  /**
   * 指认弹窗数据:同手机号的启用管理员账号
   */
  @Post('/bindCandidates')
  async bindCandidates(@Body('id') id: number) {
    return this.ok(await this.userExpertService.bindCandidates(Number(id)));
  }

  /**
   * 查询美容师门店归属变更历史
   */
  @Post('/storeHistory')
  async storeHistory(@Body() body: any) {
    return this.ok(await this.userExpertService.storeHistory(body));
  }

  /**
   * 批量导入美容师（Excel，行级校验，失败行收集进 failList 供前端导出失败清单）
   */
  @Post('/importExperts')
  async importExperts(@Body() body: any) {
    return this.ok(await this.userExpertService.importExperts(body));
  }

  /**
   * 同步绑定经销商ID（存量数据修复：新版导入/新增已直接关联门店，本接口仅兜底历史数据）
   * 匹配口径与导入一致：storeName 须为"门店名称-门店编号"整串精确匹配
   * （CONCAT(name,'-',dealerCode)，编号含"-"不能 split 解析），
   * 匹配到后一并标准化 storeName/dealerName/area/address。
   */
  @Post('/syncDealerId')
  async syncDealerId(@Body() body: any) {
    const { ids } = body; // 可以传入指定的美容师ID数组，如果不传则同步所有

    const experts = await this.userExpertEntity.find({
      where:
        ids && ids.length > 0
          ? { id: In(ids), dealerId: IsNull() }
          : { dealerId: IsNull() },
    });

    // 有效行（storeName 非空）批量精确匹配门店，一次查询避免逐行查库
    const storeNames = [
      ...new Set(experts.map(e => e.storeName).filter(Boolean)),
    ];
    const dealers = storeNames.length
      ? await this.dealerDealerEntity
          .createQueryBuilder('d')
          .select('d.id', 'id')
          .addSelect('d.name', 'name')
          .addSelect('d.dealerCode', 'dealerCode')
          .addSelect('d.parentId', 'parentId')
          .addSelect('d.province', 'province')
          .addSelect('d.city', 'city')
          .addSelect('d.district', 'district')
          .addSelect('d.address', 'address')
          .where("CONCAT(d.name, '-', d.dealerCode) IN (:...storeNames)", {
            storeNames,
          })
          .getRawMany()
      : [];
    const dealerMap = new Map(
      dealers.map(d => [d.name + '-' + d.dealerCode, d] as [string, any])
    );
    // 上级经销商批量查（dealerName 冗余字段口径同导入/add/migrate）
    const parentIds = [
      ...new Set(dealers.map(d => Number(d.parentId)).filter(Boolean)),
    ];
    const parents = parentIds.length
      ? await this.dealerDealerEntity.find({
          where: { id: In(parentIds) },
          select: ['id', 'name', 'dealerCode'],
        })
      : [];
    const parentMap = new Map(
      parents.map(p => [Number(p.id), p] as [number, any])
    );

    let successCount = 0;
    let failCount = 0;
    const failList = [];

    for (const expert of experts) {
      const dealer = expert.storeName ? dealerMap.get(expert.storeName) : null;
      if (!dealer) {
        failCount++;
        failList.push({
          id: expert.id,
          name: expert.name,
          storeName: expert.storeName,
          reason: !expert.storeName
            ? '所属门店为空'
            : `所属门店"${expert.storeName}"未匹配到门店，须为"门店名称-门店编号"格式`,
        });
        continue;
      }
      const parent = parentMap.get(Number(dealer.parentId));
      // 匹配到的是门店(isStore=1)时同步归属门店;存量修复与回填 SQL 同口径
      // (update 载荷条件组装,避免 undefined 进 UPDATE 语句)
      const updateSet: Record<string, any> = {
        dealerId: dealer.id,
        storeName: dealer.name + '-' + dealer.dealerCode,
        dealerName: parent
          ? parent.name + '-' + parent.dealerCode
          : dealer.name + '-' + dealer.dealerCode,
        area: [dealer.province, dealer.city, dealer.district]
          .filter(Boolean)
          .join('/'),
        address: dealer.address || '',
      };
      if (Number(dealer.isStore) === 1) {
        updateSet.storeId = dealer.id;
      }
      await this.userExpertEntity.update(expert.id, updateSet);
      successCount++;
    }

    return this.ok({
      message: `同步完成，成功：${successCount}条，失败：${failCount}条`,
      successCount,
      failCount,
      failList,
    });
  }
}
