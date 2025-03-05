import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { BrandBrandEntity } from '../../entity/brand';
import { BrandBrandService } from '../../service/brand';

/**
 * 品牌
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: BrandBrandEntity,
  service: BrandBrandService,
  pageQueryOp: {
    keyWordLikeFields: ['a.name'],
    fieldEq: ['a.status'],
    where: async ctx => {
      const { startTime, endTime } = ctx.request.body;
      const where = [];
      if (startTime && endTime) {
        where.push([
          'a.foundingDate >= :startTime AND a.foundingDate <= :endTime',
          { startTime, endTime },
        ]);
      }
      return where;
    },
    join: [
      // {
      //   entity: ProductInfoEntity, // 假设有 ProductInfoEntity
      //   alias: 'b',
      //   condition: 'a.id = b.brandId',
      //   type: 'leftJoin',
      // },
      // {
      //   entity: DealerInfoEntity, // 假设有 DealerInfoEntity
      //   alias: 'c',
      //   condition: 'a.id = c.brandId',
      //   type: 'leftJoin',
      // },
    ],
    select: ['a.*'],
  },
})
export class AdminBrandBrandController extends BaseController {
  @Inject()
  brandBrandService: BrandBrandService;
}
