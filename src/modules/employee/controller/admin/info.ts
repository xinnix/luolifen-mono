import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { EmployeeInfoEntity } from '../../entity/info';
import { EmployeeInfoService } from '../../service/info';
import { EmployeeDealerEntity } from '../../entity/dealer';
import { EmployeeRoleEntity } from '../../entity/role';

/**
 * 员工管理
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: EmployeeInfoEntity,
  service: EmployeeInfoService,
  pageQueryOp: {
    keyWordLikeFields: ['a.name', 'a.phone'],
    fieldEq: ['a.gender', 'a.dealerId'],
    join: [
      {
        entity: EmployeeDealerEntity,
        alias: 'b',
        condition: 'a.dealerId = b.id',
        type: 'leftJoin',
      },
      {
        entity: EmployeeRoleEntity,
        alias: 'c',
        condition: 'a.roleId = c.id',
        type: 'leftJoin',
      },
    ],
    select: ['a.*', 'b.name as dealerName', 'c.name as roleName'],
  },
})
export class AdminEmployeeInfoController extends BaseController {
  @Inject()
  employeeInfoService: EmployeeInfoService;
}
