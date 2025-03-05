import { Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { EmployeeRoleEntity } from '../entity/role';

/**
 * 角色信息
 */
@Provide()
export class EmployeeRoleService extends BaseService {
  @InjectEntityModel(EmployeeRoleEntity)
  employeeRoleEntity: Repository<EmployeeRoleEntity>;
}
