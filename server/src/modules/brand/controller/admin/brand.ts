import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { BrandBrandEntity } from '../../entity/brand';
import { BrandBrandService } from '../../service/brand';
import { SelectQueryBuilder } from 'typeorm';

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
    extend: async (find: SelectQueryBuilder<BrandBrandEntity>) => {
      find.andWhere('isDeleted = 0');
    },
    select: ['a.*'],
  },
  listQueryOp: {
    extend: async (find: SelectQueryBuilder<BrandBrandEntity>) => {
      find.andWhere('isDeleted = 0');
    },
    select: ['a.*'],
  },
})
export class AdminBrandBrandController extends BaseController {
  @Inject()
  brandBrandService: BrandBrandService;
}
