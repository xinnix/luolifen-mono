import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ProductBrandEntity } from '../entity/brand';

/**
 * 品牌信息
 */
@Provide()
export class ProductBrandService extends BaseService {
  @InjectEntityModel(ProductBrandEntity)
  productBrandEntity: Repository<ProductBrandEntity>;
}
