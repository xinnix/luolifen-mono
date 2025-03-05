import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ProductInventoryAlertEntity } from '../entity/inventoryAlert';

/**
 * 库存预警设置
 */
@Provide()
export class ProductInventoryAlertService extends BaseService {
  @InjectEntityModel(ProductInventoryAlertEntity)
  productInventoryAlertEntity: Repository<ProductInventoryAlertEntity>;
}
