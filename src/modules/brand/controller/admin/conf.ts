import { CoolController, BaseController } from '@cool-midway/core';
import { BrandConfEntity } from '../../entity/conf';
/**
 * 品牌
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: BrandConfEntity,
})
export class AdminBrandConfController extends BaseController {}
