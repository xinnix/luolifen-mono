import { Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { EmployeeDealerEntity } from '../entity/dealer';

/**
 * 经销商信息
 */
@Provide()
export class EmployeeDealerService extends BaseService {
  @InjectEntityModel(EmployeeDealerEntity)
  employeeDealerEntity: Repository<EmployeeDealerEntity>;
}
