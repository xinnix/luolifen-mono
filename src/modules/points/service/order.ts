import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { PointsOrderEntity } from '../entity/order';

/**
 * 商城订单
 */
@Provide()
export class PointsOrderService extends BaseService {
  @InjectEntityModel(PointsOrderEntity)
  pointsOrderEntity: Repository<PointsOrderEntity>;
}
