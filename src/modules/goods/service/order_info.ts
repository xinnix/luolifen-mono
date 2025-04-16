import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { GoodsOrderInfoEntity } from '../entity/order_info';

/**
 * 订单信息
 */
@Provide()
export class GoodsOrderInfoService extends BaseService {
  @InjectEntityModel(GoodsOrderInfoEntity)
  goodsOrderInfoEntity: Repository<GoodsOrderInfoEntity>;
}
