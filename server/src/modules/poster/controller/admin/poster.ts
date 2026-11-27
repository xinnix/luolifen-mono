import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { PosterPosterEntity } from '../../entity/poster';
import { PosterPosterService } from '../../service/poster';
import { BrandBrandEntity } from '../../../brand/entity/brand';
import { BaseSysUserService } from '../../../base/service/sys/user';
import { SelectQueryBuilder } from 'typeorm';

/**
 * 商品信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: PosterPosterEntity,
  service: PosterPosterService,
  pageQueryOp: {
    // 不配置 keyWordLikeFields/fieldEq：参数化占位符会与共享 sqlParams 错位报
    // ER_PARSE_ERROR（原因见 goods.ts 注释），关键字/状态筛选在 extend 内内联处理。
    select: ['a.*', 'b.name as brandName'],
    join: [
      {
        entity: BrandBrandEntity,
        alias: 'b',
        condition: 'b.id = a.brandId',
      },
    ],
    extend: async (find: SelectQueryBuilder<PosterPosterEntity>, ctx?: any) => {
      // 关键字搜索（原 keyWordLikeFields: ['title']）：内联并转义防注入
      const keyword = ctx?.request?.body?.keyWord;
      if (keyword || keyword === 0) {
        const kw = String(keyword).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        find.andWhere(`a.title LIKE '%${kw}%'`);
      }
      // 是否启用筛选（原 fieldEq: ['status']）：内联，仅接受数值
      const status = ctx?.request?.body?.status;
      if (status || status === 0) {
        const n = Number(status);
        if (Number.isFinite(n)) find.andWhere(`a.status = ${n}`);
      }
      // 按当前管理员可管理的品牌做数据隔离
      // 超管 / 未配置 brandIds 的非超管 → 不限；其余仅看本人品牌
      const admin = ctx?.admin;
      let permittedBrandIds: number[] | null = null; // null 表示不限
      if (admin && admin.username !== 'admin') {
        const userService = await ctx.requestContext.getAsync(
          BaseSysUserService
        );
        const userInfo = await userService.person(admin.userId);
        const ids = (userInfo.brandIds || [])
          .map((id: any) => Number(id))
          .filter((n: number) => Number.isFinite(n) && n > 0);
        if (ids.length > 0) {
          permittedBrandIds = ids;
        }
      }
      // 前端下拉选的品牌（POST body.brandId），0/空视为未选
      const reqBrandId = Number(ctx?.request?.body?.brandId);
      const hasReqBrandId = Number.isFinite(reqBrandId) && reqBrandId > 0;
      if (hasReqBrandId) {
        // 指定品牌必须在权限范围内，越权则置空
        if (permittedBrandIds && !permittedBrandIds.includes(reqBrandId)) {
          find.andWhere('1 = 0');
        } else {
          find.andWhere(`a.brandId = ${reqBrandId}`);
        }
      } else if (permittedBrandIds) {
        // 未指定品牌但存在权限限制 → 仅本人品牌。
        // 使用内联值规避 cool-midway getSql()+sqlParams 参数错位问题
        find.andWhere(`a.brandId IN (${permittedBrandIds.join(',')})`);
      }
    },
  },
})
export class AdminPosterPosterController extends BaseController {
  @Inject()
  posterPosterService: PosterPosterService;
}
