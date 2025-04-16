import { Body, Inject, Post, Provide } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { InventoryStockEntity } from '../../entity/stock';
import { InventoryStockService } from '../../service/stock';

/**
 * 库存管理
 */
@Provide()
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: InventoryStockEntity,
  service: InventoryStockService,
  pageQueryOp: {
    fieldEq: ['dealerId', 'productId', 'warehouseId'],
    select: ['a.*'],
    join: [],
  },
})
export class AdminInventoryStockController extends BaseController {
  @Inject()
  inventoryStockService: InventoryStockService;

  /**
   * 库存调整
   */
  @Post('/adjust')
  async adjust(@Body() params) {
    return this.ok(await this.inventoryStockService.adjust(params));
  }
}
