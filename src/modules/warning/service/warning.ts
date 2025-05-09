import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { WarningWarningEntity } from '../entity/warning';

/**
 * 库存预警信息
 */
@Provide()
export class WarningWarningService extends BaseService {
  @InjectEntityModel(WarningWarningEntity)
  warningWarningEntity: Repository<WarningWarningEntity>;
}
