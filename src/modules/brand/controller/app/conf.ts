import {
  CoolController,
  BaseController,
  CoolUrlTag,
  TagTypes,
} from '@cool-midway/core';
import { BrandConfEntity } from '../../entity/conf';
import { SelectQueryBuilder } from 'typeorm';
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
    // 软删除的配置（随品牌删除）不对小程序端暴露；
    // 本仓库读路径无全局 isDeleted 过滤，须逐查询显式声明
    extend: async (find: SelectQueryBuilder<BrandConfEntity>) => {
      find.andWhere('isDeleted = 0');
    },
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
