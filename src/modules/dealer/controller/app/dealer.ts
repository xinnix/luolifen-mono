import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { DealerDealerEntity } from '../../entity/dealer';
import { DealerDealerService } from '../../service/dealer';

/**
 * 经销商
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: DealerDealerEntity,
  service: DealerDealerService,
  pageQueryOp: {
    keyWordLikeFields: ['name', 'address'],
    fieldEq: ['level', 'status', 'phone', 'email', 'parentId', 'isStore'],
  },
  listQueryOp: {
    keyWordLikeFields: ['name', 'address'],
    fieldEq: ['level', 'status', 'phone', 'email', 'parentId', 'isStore'],
  },
})
export class AppDealerDealerController extends BaseController {
  @Inject()
  dealerDealerService: DealerDealerService;
}
