import {
  CoolController,
  BaseController,
  CoolUrlTag,
  TagTypes,
} from '@cool-midway/core';
import { BrandConfEntity } from '../../entity/conf';
/**
 * 品牌
 */
@CoolUrlTag({
  key: TagTypes.IGNORE_TOKEN,
  value: ['list'],
})
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: BrandConfEntity,
  listQueryOp: {
    fieldEq: ['appId', 'brandId'],
    select: [
      'appId',
      'servicePhone',
      'serviceLink',
      'corpId',
      'logo',
      'mainBg',
      'splashScreen',
    ],
  },
})
export class AppBrandConfController extends BaseController {}
