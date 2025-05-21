import { Body, Inject, Post, Provide } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { InventoryAdjustEntity } from '../../entity/adjust';
import { InventoryAdjustService } from '../../service/adjust';

/**
 * 库存管理
 */
@Provide()
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: InventoryAdjustEntity,
  listQueryOp: {
    fieldEq: ['dealerId', 'productId'],
  },
})
export class AdminInventoryAdjustController extends BaseController {
  @Inject()
  inventoryAdjustService: InventoryAdjustService;

  @Post('/adjust')
  async adjust(@Body() body: any) {
    return this.ok(await this.inventoryAdjustService.adjust(body));
  }
}
