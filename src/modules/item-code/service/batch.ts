import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ItemCodeBatchEntity } from '../entity/batch';

/**
 * 码批次
 */
@Provide()
export class ItemCodeBatchService extends BaseService {
  @InjectEntityModel(ItemCodeBatchEntity)
  itemCodeBatchEntity: Repository<ItemCodeBatchEntity>;
}
