import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { InventoryStockEntity } from '../../entity/stock';
import { InventoryStockService } from '../../service/stock';

/**
 * 库存记录
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: InventoryStockEntity,
  service: InventoryStockService,
  pageQueryOp: {
    fieldEq: ['a.productId', 'a.warehouseId'],
  },
})
export class AdminInventoryStockController extends BaseController {
  @Inject()
  inventoryStockService: InventoryStockService;
}
