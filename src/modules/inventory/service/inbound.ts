import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { InventoryInboundEntity } from '../entity/inbound';

/**
 * 入库单
 */
@Provide()
export class InventoryInboundService extends BaseService {
  @InjectEntityModel(InventoryInboundEntity)
  inventoryInboundEntity: Repository<InventoryInboundEntity>;
}
