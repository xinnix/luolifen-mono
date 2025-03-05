import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ProductInventoryEntity } from '../entity/inventory';

/**
 * 库存信息
 */
@Provide()
export class ProductInventoryService extends BaseService {
  @InjectEntityModel(ProductInventoryEntity)
  productInventoryEntity: Repository<ProductInventoryEntity>;
}
