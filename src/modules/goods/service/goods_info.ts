import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { GoodsGoodsInfoEntity } from '../entity/goods_info';

/**
 * 商品信息
 */
@Provide()
export class GoodsGoodsInfoService extends BaseService {
  @InjectEntityModel(GoodsGoodsInfoEntity)
  goodsGoodsInfoEntity: Repository<GoodsGoodsInfoEntity>;
}
