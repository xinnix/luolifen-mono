import { Inject } from '@midwayjs/core';
import {
  CoolController,
  BaseController,
  CoolUrlTag,
  TagTypes,
} from '@cool-midway/core';
import { GoodsGoodsEntity } from '../../entity/goods';
import { GoodsGoodsService } from '../../service/goods';

/**
 * 商品信息
 */
@CoolUrlTag({
  key: TagTypes.IGNORE_TOKEN,
  value: ['list', 'page'],
})
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: GoodsGoodsEntity,
  service: GoodsGoodsService,
  pageQueryOp: {
    keyWordLikeFields: ['name'],
    fieldEq: ['status', 'brandId'],
  },
  listQueryOp: {
    keyWordLikeFields: ['name'],
    fieldEq: ['status', 'brandId'],
  },
})
export class AppGoodsGoodsController extends BaseController {
  @Inject()
  goodsGoodsService: GoodsGoodsService;
}
