import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { InventoryOutboundDetailEntity } from '../entity/outboundDetail';

/**
 * 出库明细
 */
@Provide()
export class InventoryOutboundDetailService extends BaseService {
  @InjectEntityModel(InventoryOutboundDetailEntity)
  inventoryOutboundDetailEntity: Repository<InventoryOutboundDetailEntity>;
}
