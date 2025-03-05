import { Inject, Provide } from '@midwayjs/core';
import { BaseService } from '@cool-midway/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import { ProductDealerBrandEntity } from '../entity/dealerBrand';

/**
 * 经销商品牌关系
 */
@Provide()
export class ProductDealerBrandService extends BaseService {
  @InjectEntityModel(ProductDealerBrandEntity)
  productDealerBrandEntity: Repository<ProductDealerBrandEntity>;
}
