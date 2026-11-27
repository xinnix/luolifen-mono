import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { GoodsStockRecordEntity } from '../../entity/stockRecord';

/**
 * 商品信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: GoodsStockRecordEntity,
  pageQueryOp: {
    fieldEq: ['goodsId'],
  },
})
export class AdminGoodsStockRecordController extends BaseController {}
