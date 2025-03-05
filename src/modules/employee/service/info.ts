import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, UpdateResult } from 'typeorm';
import { EmployeeInfoEntity } from '../entity/info';
import * as bcrypt from 'bcrypt';

/**
 * 员工信息
 */
@Provide()
export class EmployeeInfoService extends BaseService {
  @InjectEntityModel(EmployeeInfoEntity)
  employeeInfoEntity: Repository<EmployeeInfoEntity>;

  async add(param: any) {
    const { password } = param;
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(password, saltRounds);
    param.password = hashedPassword;
    return await this.employeeInfoEntity.save(param);
  }

  async update(param: any): Promise<void> {
    if (param.password) {
      const { password } = param;
      const saltRounds = 10;
      const hashedPassword = await bcrypt.hash(password, saltRounds);
      param.password = hashedPassword;
    }
    await this.employeeInfoEntity.update(param.id, param);
  }
}
