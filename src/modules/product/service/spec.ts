import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ProductSpecEntity } from '../entity/spec';

/**
 * 规格信息
 */
@Provide()
export class ProductSpecService extends BaseService {
  @InjectEntityModel(ProductSpecEntity)
  productSpecEntity: Repository<ProductSpecEntity>;
}
