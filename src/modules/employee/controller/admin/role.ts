import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { EmployeeRoleEntity } from '../../entity/role';
import { EmployeeRoleService } from '../../service/role';

/**
 * 角色管理
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: EmployeeRoleEntity,
  service: EmployeeRoleService,
  pageQueryOp: {
    keyWordLikeFields: ['a.name'],
  },
})
export class AdminEmployeeRoleController extends BaseController {
  @Inject()
  employeeRoleService: EmployeeRoleService;
}
