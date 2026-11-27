import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { DealerBrandEntity } from '../entity/dealerBrand';

/**
 * 经销商品牌关系
 */
@Provide()
export class DealerBrandService extends BaseService {
  @InjectEntityModel(DealerBrandEntity)
  dealerBrandEntity: Repository<DealerBrandEntity>;
}
