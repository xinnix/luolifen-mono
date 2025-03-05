import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ProductInventoryAlertEntity } from '../../entity/inventoryAlert';
import { ProductInventoryAlertService } from '../../service/inventoryAlert';
import { ProductInventoryEntity } from '../../entity/inventory';

/**
 * 库存预警
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ProductInventoryAlertEntity,
  service: ProductInventoryAlertService,
  pageQueryOp: {
    keyWordLikeFields: [],
    join: [
      {
        entity: ProductInventoryEntity,
        alias: 'b',
        condition: 'a.inventoryId = b.id',
        type: 'leftJoin',
      },
    ],
    select: ['a.*', 'b.name as productName'],
    where: async ctx => {
      const { inventoryId } = ctx.request.body;
      if (inventoryId) {
        return [['a.inventoryId = :inventoryId', { inventoryId }]];
      }
    },
  },
})
export class AdminProductInventoryAlertController extends BaseController {
  @Inject()
  productInventoryAlertService: ProductInventoryAlertService;
}
