import { CoolController, BaseController } from '@cool-midway/core';
import { BrandConfEntity } from '../../entity/conf';
import { SelectQueryBuilder } from 'typeorm';
/**
 * 品牌
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: BrandConfEntity,
  pageQueryOp: {
    extend: async (find: SelectQueryBuilder<BrandConfEntity>) => {
      find.andWhere('isDeleted = 0');
    },
    select: ['a.*'],
  },
})
export class AdminBrandConfController extends BaseController {}
