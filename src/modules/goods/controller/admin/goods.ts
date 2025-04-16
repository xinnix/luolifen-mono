import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { GoodsGoodsInfoEntity } from '../../entity/goods_info';
import { GoodsGoodsInfoService } from '../../service/goods_info';

/**
 * 商品信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: GoodsGoodsInfoEntity,
  service: GoodsGoodsInfoService,
  pageQueryOp: {
    keyWordLikeFields: ['a.name'],
    fieldEq: ['a.status'],
    fieldLike: [],
  },
})
export class AdminGoodsGoodsController extends BaseController {
  @Inject()
  goodsGoodsInfoService: GoodsGoodsInfoService;
}
