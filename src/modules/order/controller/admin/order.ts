import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { OrderOrderEntity } from '../../entity/order';
import { OrderOrderService } from '../../service/order';
import { BaseSysUserEntity } from '../../../base/entity/sys/user';
import { ProductProductEntity } from '../../../product/entity/product';
import { SelectQueryBuilder } from 'typeorm';

/**
 * 订单
 */
@CoolController({
  api: ['page', 'list', 'info', 'update', 'delete', 'add'],
  entity: OrderOrderEntity,
  service: OrderOrderService,
  pageQueryOp: {
    keyWordLikeFields: ['a.orderNumber'],
    fieldEq: ['a.userId', 'a.orderStatus'],
    where: async ctx => {
      const { createDateStart, createDateEnd } = ctx.request.body;
      if (createDateStart && createDateEnd) {
        return [
          [
            'a.createTime >= :createDateStart AND a.createTime <= :createDateEnd',
            { createDateStart, createDateEnd },
          ],
        ];
      }
    },
    join: [
      {
        entity: BaseSysUserEntity,
        alias: 'b',
        condition: 'a.userId = b.id',
        type: 'leftJoin',
      },
      {
        entity: ProductProductEntity,
        alias: 'c',
        condition: 'a.productId = c.id',
        type: 'leftJoin',
      },
    ],
    select: ['a.*', 'b.username as userName', 'c.productName as productName'],
  },
})
export class AdminOrderOrderController extends BaseController {
  @Inject()
  orderOrderService: OrderOrderService;
}
