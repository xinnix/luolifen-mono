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
    keyWordLikeFields: ['a.name', 'a.address'],
    fieldEq: ['a.level', 'a.status', 'a.phone', 'a.email', 'a.parentId'],
    join: [
      {
        entity: DealerDealerEntity,
        alias: 'b',
        condition: 'a.parentId = b.id',
        type: 'leftJoin',
      },
    ],
    select: ['a.*', 'b.name as parentName'],
  },
})
export class AdminDealerDealerController extends BaseController {
  @Inject()
  dealerDealerService: DealerDealerService;
}
