import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ProductInventoryLogEntity } from '../entity/inventoryLog';

/**
 * 出入库记录
 */
@Provide()
export class ProductInventoryLogService extends BaseService {
  @InjectEntityModel(ProductInventoryLogEntity)
  productInventoryLogEntity: Repository<ProductInventoryLogEntity>;
}
