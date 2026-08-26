import { Inject } from '@midwayjs/core';
import {
  CoolController,
  BaseController,
  CoolUrlTag,
  TagTypes,
} from '@cool-midway/core';
import { GoodsGoodsEntity } from '../../entity/goods';
import { GoodsGoodsService } from '../../service/goods';
import { SelectQueryBuilder } from 'typeorm';

/**
 * 商品信息
 */
@CoolUrlTag({
  key: TagTypes.IGNORE_TOKEN,
  value: ['list', 'page', 'info'],
})
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: GoodsGoodsEntity,
  service: GoodsGoodsService,
  pageQueryOp: {
    keyWordLikeFields: ['name'],
    fieldEq: ['status', 'brandId'],
    extend: async (find: SelectQueryBuilder<GoodsGoodsEntity>, ctx) => {
      find.andWhere('a.isDeleted = 0');
      // 礼品类型过滤：默认只展示普通礼品（targetType=0）；产品专家商城传 targetType=1。
      // 注意：extend 内禁止参数化占位符（sqlParams 错位历史坑），targetType 内联整数 0/1 无注入面；
      // 也不能把 targetType 放进 fieldEq（会与 extend 双重作用）。
      const targetType = Number(ctx?.request?.body?.targetType);
      find.andWhere(
        Number.isFinite(targetType) ? `a.targetType = ${targetType}` : 'a.targetType = 0'
      );
    },
  },
  listQueryOp: {
    keyWordLikeFields: ['name'],
    fieldEq: ['status', 'brandId'],
    extend: async (find: SelectQueryBuilder<GoodsGoodsEntity>, ctx) => {
      const targetType = Number(ctx?.request?.body?.targetType);
      find.andWhere(
        Number.isFinite(targetType) ? `a.targetType = ${targetType}` : 'a.targetType = 0'
      );
    },
  },
})
export class AppGoodsGoodsController extends BaseController {
  @Inject()
  goodsGoodsService: GoodsGoodsService;
}
