import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { PointsProductEntity } from '../entity/product';

/**
 * 积分商品
 */
@Provide()
export class PointsProductService extends BaseService {
  @InjectEntityModel(PointsProductEntity)
  pointsProductEntity: Repository<PointsProductEntity>;
}
