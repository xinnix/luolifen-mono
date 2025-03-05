import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { InventoryOutboundEntity } from '../entity/outbound';

/**
 * 出库单
 */
@Provide()
export class InventoryOutboundService extends BaseService {
  @InjectEntityModel(InventoryOutboundEntity)
  inventoryOutboundEntity: Repository<InventoryOutboundEntity>;
}
