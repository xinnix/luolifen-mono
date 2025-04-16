import { Provide, Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { InventoryWarningEntity } from '../../entity/warning';
import { InventoryWarningService } from '../../service/warning';
import { BaseSysUserEntity } from '../../../base/entity/sys/user';
import { ProductProductEntity } from '../../../product/entity/product';

/**
 * 库存预警
 */
@Provide()
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: InventoryWarningEntity,
  service: InventoryWarningService,
  pageQueryOp: {
    fieldEq: ['stockId', 'status', 'handlerId'],
    select: ['a.*'],
    join: [],
  },
})
export class AdminInventoryWarningController extends BaseController {
  @Inject()
  inventoryWarningService: InventoryWarningService;
}
