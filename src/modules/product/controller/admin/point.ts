import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ProductPointEntity } from '../../entity/point';
import { ProductPointService } from '../../service/point';
import { ProductProductEntity } from '../../entity/product';
import { BrandBrandEntity } from '../../../brand/entity/brand';
import { BaseSysUserService } from '../../../base/service/sys/user';
import { SelectQueryBuilder } from 'typeorm';

/**
 * 产品信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ProductPointEntity,
  service: ProductPointService,
  pageQueryOp: {
    keyWordLikeFields: ['name'],
    fieldEq: [
      {
        column: 'a.status',
        requestParam: 'status',
      },
      {
        column: 'a.isActivity',
        requestParam: 'isActivity',
      },
    ],
    fieldLike: [
      {
        column: 'b.name',
        requestParam: 'productName',
      },
    ],
    select: [
      'a.*',
      'b.name as productName',
      'c.name as brandName',
      'b.catNumber as productCatNumber',
      'b.price as productPrice',
    ],
    join: [
      {
        entity: ProductProductEntity,
        alias: 'b',
        condition: 'b.id = a.productId',
      },
      {
        entity: BrandBrandEntity,
        alias: 'c',
        condition: 'c.id = a.brandId',
      },
    ],
    extend: async (find: SelectQueryBuilder<ProductPointEntity>, ctx?: any) => {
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
export class AdminProductPointController extends BaseController {
  @Inject()
  productPointService: ProductPointService;
}
