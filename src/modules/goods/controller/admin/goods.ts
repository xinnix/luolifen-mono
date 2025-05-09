import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { GoodsGoodsEntity } from '../../entity/goods';
import { GoodsGoodsService } from '../../service/goods';

/**
 * 商品信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: GoodsGoodsEntity,
  service: GoodsGoodsService,
  pageQueryOp: {
    keyWordLikeFields: ['a.name'],
    fieldEq: ['a.status'],
    fieldLike: [],
  },
})
export class AdminGoodsGoodsController extends BaseController {
  @Inject()
  goodsGoodsService: GoodsGoodsService;
}
