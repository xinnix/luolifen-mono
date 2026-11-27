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
    // 小程序门店选择页按省/市过滤拉取（首屏本省优先，其余省份懒加载）
    fieldEq: ['level', 'status', 'phone', 'email', 'parentId', 'isStore', 'province', 'city'],
  },
  listQueryOp: {
    keyWordLikeFields: ['name', 'address'],
    fieldEq: ['level', 'status', 'phone', 'email', 'parentId', 'isStore', 'province', 'city'],
  },
})
export class AppDealerDealerController extends BaseController {
  @Inject()
  dealerDealerService: DealerDealerService;
}
