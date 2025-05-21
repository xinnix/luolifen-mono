import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { OrderGoodsEntity } from '../../entity/goods';

/**
 * 订单商品信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: OrderGoodsEntity,
  listQueryOp: {
    fieldEq: ['orderId'],
  },
})
export class AdminOrderGoodsController extends BaseController {}
