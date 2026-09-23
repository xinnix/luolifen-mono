import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { OrderOrderEntity } from '../../entity/order';
import { OrderOrderService } from '../../service/order';
import { DealerDealerEntity } from '../../../dealer/entity/dealer';

/**
 * 订单
 */
@CoolController({
  api: ['page', 'list', 'info', 'update', 'delete', 'add'],
  entity: OrderOrderEntity,
  service: OrderOrderService,
  serviceApis: [
    { method: 'batchShip', summary: '一键发货（批量美容师订单，免填物流）' },
  ],
  pageQueryOp: {
    fieldEq: ['dealerId', 'status', 'orderNum'],
  },
})
export class AdminOrderOrderController extends BaseController {
  @Inject()
  orderOrderService: OrderOrderService;
}
