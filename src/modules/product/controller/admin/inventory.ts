import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ProductInventoryEntity } from '../../entity/inventory';
import { ProductInventoryService } from '../../service/inventory';

/**
 * 库存信息
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ProductInventoryEntity,
  service: ProductInventoryService,
  pageQueryOp: {
    keyWordLikeFields: ['a.name', 'a.specification'],
    fieldEq: ['a.supplier', 'a.location'],
  },
})
export class AdminProductInventoryController extends BaseController {
  @Inject()
  productInventoryService: ProductInventoryService;
}
