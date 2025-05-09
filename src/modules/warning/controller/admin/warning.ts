import { Provide, Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { WarningWarningEntity } from '../../entity/warning';
import { WarningWarningService } from '../../service/warning';
import { BaseSysUserEntity } from '../../../base/entity/sys/user';
import { ProductProductEntity } from '../../../product/entity/product';

/**
 * 库存预警
 */
@Provide()
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: WarningWarningEntity,
  service: WarningWarningService,
  pageQueryOp: {
    fieldEq: ['dealerId', 'status', 'handlerId'],
    select: ['a.*'],
    join: [],
  },
})
export class AdminWarningWarningController extends BaseController {
  @Inject()
  warningWarningService: WarningWarningService;
}
