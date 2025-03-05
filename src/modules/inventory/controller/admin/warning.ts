import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { InventoryWarningEntity } from '../../entity/warning';
import { InventoryWarningService } from '../../service/warning';
import { BaseSysUserEntity } from '../../../base/entity/sys/user';
import { ProductProductEntity } from '../../../product/entity/product';

/**
 * 库存预警信息
 */
@CoolController({
  api: ['page', 'list', 'info', 'update', 'delete', 'add'],
  entity: InventoryWarningEntity,
  service: InventoryWarningService,
  pageQueryOp: {
    keyWordLikeFields: ['b.name'],
    fieldEq: ['a.status', 'a.handlerId'],
    where: async ctx => {
      const { startTime, endTime } = ctx.request.body;
      const where = [];
      if (startTime && endTime) {
        where.push([
          'a.triggerTime BETWEEN :startTime AND :endTime',
          { startTime, endTime },
        ]);
      }
      return where;
    },
    join: [
      {
        entity: ProductProductEntity,
        alias: 'b',
        condition: 'a.productId = b.id',
        type: 'leftJoin',
      },
      {
        entity: BaseSysUserEntity,
        alias: 'c',
        condition: 'a.handlerId = c.id',
        type: 'leftJoin',
      },
    ],
    select: ['a.*', 'b.name as inventoryName', 'c.nickName as handlerName'],
  },
})
export class AdminInventoryWarningController extends BaseController {
  @Inject()
  inventoryWarningService: InventoryWarningService;
}
