import { Inject } from '@midwayjs/core';
import { CoolController, BaseController } from '@cool-midway/core';
import { ProductDealerBrandEntity } from '../../entity/dealerBrand';
import { ProductDealerBrandService } from '../../service/dealerBrand';

/**
 * 经销商品牌关系
 */
@CoolController({
  api: ['add', 'delete', 'update', 'info', 'list', 'page'],
  entity: ProductDealerBrandEntity,
  service: ProductDealerBrandService,
  pageQueryOp: {
    fieldEq: ['a.dealerId', 'a.level'],
  },
})
export class AdminProductDealerBrandController extends BaseController {
  @Inject()
  productDealerBrandService: ProductDealerBrandService;
}
