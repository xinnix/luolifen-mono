import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { PointsOrderEntity } from '../../entity/order';
import { PointsOrderService } from '../../service/order';
import { PointsProductEntity } from '../../entity/product';

/**
 * 商城订单
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: PointsOrderEntity,
  service: PointsOrderService,
  pageQueryOp: {
    fieldEq: [],
    keyWordLikeFields: [],
    where: async ctx => {
      const { startTime, endTime, orderStatus } = ctx.request.body;
      const where = [];
      if (startTime) {
        where.push(['a.orderTime >= :startTime', { startTime }]);
      }
      if (endTime) {
        where.push(['a.orderTime <= :endTime', { endTime }]);
      }
      if (orderStatus && orderStatus.length > 0) {
        where.push(['a.orderStatus IN (:...orderStatus)', { orderStatus }]);
      }
      return where;
    },
    join: [
      {
        entity: PointsProductEntity,
        alias: 'b',
        condition: 'a.productId = b.id',
        type: 'leftJoin',
      },
    ],
    select: ['a.*', 'b.productName'],
  },
})
export class AdminPointsOrderController extends BaseController {
  @Inject()
  pointsOrderService: PointsOrderService;
}
