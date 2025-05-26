import { Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ProductPointEntity } from '../entity/point';

/**
 * 产品信息
 */
@Provide()
export class ProductPointService extends BaseService {
  @InjectEntityModel(ProductPointEntity)
  productPointEntity: Repository<ProductPointEntity>;
}
