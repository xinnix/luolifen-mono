import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { EmployeeDealerEntity } from '../../entity/dealer';
import { EmployeeDealerService } from '../../service/dealer';

/**
 * 经销商管理
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: EmployeeDealerEntity,
  service: EmployeeDealerService,
  pageQueryOp: {
    keyWordLikeFields: ['a.name', 'a.contactPerson'],
    fieldLike: [{ column: 'a.address', requestParam: 'address' }],
  },
})
export class AdminEmployeeDealerController extends BaseController {
  @Inject()
  employeeDealerService: EmployeeDealerService;
}
