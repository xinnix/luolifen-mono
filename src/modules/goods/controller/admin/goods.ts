import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { GoodsGoodsEntity } from '../../entity/goods';
import { GoodsGoodsService } from '../../service/goods';
import { BrandBrandEntity } from '../../../brand/entity/brand';

/**
 * 商品信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: GoodsGoodsEntity,
  service: GoodsGoodsService,
  pageQueryOp: {
    select: ['a.*', 'b.name as brandName'],
    fieldEq: [
      {
        column: 'a.brandId',
        requestParam: 'brandId',
      },
    ],
    fieldLike: [],
    join: [
      {
        entity: BrandBrandEntity,
        alias: 'b',
        condition: 'a.brandId = b.id',
        type: 'leftJoin',
      },
    ],
  },
})
export class AdminGoodsGoodsController extends BaseController {
  @Inject()
  goodsGoodsService: GoodsGoodsService;
}
