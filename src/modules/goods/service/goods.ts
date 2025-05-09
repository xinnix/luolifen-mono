import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { GoodsGoodsEntity } from '../entity/goods';

/**
 * 商品信息
 */
@Provide()
export class GoodsGoodsService extends BaseService {
  @InjectEntityModel(GoodsGoodsEntity)
  goodsGoodsEntity: Repository<GoodsGoodsEntity>;
}
