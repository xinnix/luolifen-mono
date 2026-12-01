import {
  CoolController,
  BaseController,
  CoolUrlTag,
  TagTypes,
} from '@cool-midway/core';
import { BrandConfEntity } from '../../entity/conf';
import { SelectQueryBuilder } from 'typeorm';

/**
 * 小程序端能看到的品牌配置字段，list 和 page 共用
 */
const APP_VISIBLE_FIELDS = [
  'appId',
  'servicePhone',
  'serviceLink',
  'corpId',
  'logo',
  'mainBg',
  'splashScreen',
];

/**
 * 软删除的配置（随品牌删除）不对小程序端暴露；
 * 本仓库读路径无全局 isDeleted 过滤，须逐查询显式声明
 */
const hideDeleted = async (find: SelectQueryBuilder<BrandConfEntity>) => {
  find.andWhere('isDeleted = 0');
};

/**
 * 品牌配置（小程序端）
 *
 * 只开放查询，增删改只走后台接口。info 按 id 取整行，
 * 所以要用 infoIgnoreProperty 把密钥字段扣掉。
 */
@CoolUrlTag({
  key: TagTypes.IGNORE_TOKEN,
  value: ['list'],
})
@CoolController({
  api: ['list', 'info', 'page'],
  entity: BrandConfEntity,
  infoIgnoreProperty: [
    'secret',
    'mpSecret',
    'publicKey',
    'privateKey',
    'apiV3Key',
  ],
  listQueryOp: {
    fieldEq: ['appId', 'brandId'],
    extend: hideDeleted,
    select: APP_VISIBLE_FIELDS,
  },
  pageQueryOp: {
    fieldEq: ['appId', 'brandId'],
    extend: hideDeleted,
    select: APP_VISIBLE_FIELDS,
  },
})
export class AppBrandConfController extends BaseController {}
