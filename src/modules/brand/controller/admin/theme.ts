import { CoolController, BaseController } from '@cool-midway/core';
import { BrandThemeEntity } from '../../entity/theme';

/**
 * 品牌主题
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: BrandThemeEntity,
  pageQueryOp: {
    keyWordLikeFields: ['a.name', 'a.code'],
    fieldEq: ['a.status'],
    select: ['a.*'],
  },
})
export class AdminBrandThemeController extends BaseController {}
